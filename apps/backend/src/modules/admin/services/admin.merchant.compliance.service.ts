import { prisma, DocumentStatus, MerchantStatus, PayoutVerificationStatus, type DocumentComplianceSeverity } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { ApiError } from "@/errors/ApiError"
import { getCountryIdFromSlug } from "../helpers/get-country-id.helper"
import { DEFAULT_EXPIRY_LOOKAHEAD_DAYS, MAX_COMPLIANCE_MERCHANT_SCAN, MAX_COMPLIANCE_DOCUMENT_SCAN } from "@/constants/merchant"
import { buildMerchantScopeFilter } from "./admin.merchant.service"
import { getAllowedDocumentTypes } from "@/modules/merchant"
import { auditService } from "@/services/audit"
import { sendEmail } from "@/lib/email/mailer"
import { buildComplianceNoticeEmail } from "@/lib/email/templates/compliance-notice"
import { toCsv } from "@/lib/csv"
import { assertClaimedByActor } from "./admin.merchant.compliance-case.service"

/*
 * Cross-merchant document-expiry visibility for the ERP. Deliberately
 * separate from admin.merchant.service.ts (already large) — this is one
 * narrow concern (compliance/expiry), not a general merchant-document
 * subsystem, and doesn't touch the document-review workflow at all.
 *
 * Scoped to MerchantDocument only — OutletDocument is out of scope here,
 * matching the current phase's explicit deferral of outlet
 * administration. The document requirement/type system itself
 * (DocumentTypeConfig) is unchanged; this only reads it.
 */

//* Same scope-filter shape as admin.merchant.service.ts's buildMerchantScopeFilter,
//* but through the merchant relation (MerchantDocument -> MerchantAccount) rather
//* than a direct countryId column. A nested relation filter like this also
//* naturally excludes documents with no merchant yet (still application-only).
function buildDocumentMerchantScopeFilter(scope: AdminScopeContext, requestedCountryId?: string, search?: string) {
  const merchantWhere: Record<string, unknown> = {}
  if (scope.isGlobal) {
    if (requestedCountryId) merchantWhere.countryId = requestedCountryId
  } else {
    const allowedCountries = requestedCountryId && scope.countryIds.includes(requestedCountryId)
      ? [requestedCountryId]
      : scope.countryIds
    merchantWhere.countryId = { in: allowedCountries }
  }
  if (search) merchantWhere.legalBusinessName = { contains: search, mode: "insensitive" }

  // A nested relation filter object — even {} — still requires the relation
  // to exist, same effect as the explicit isNot: null below. Kept explicit
  // for the no-filter case since MerchantDocument.merchantId is nullable
  // (application-only documents with no merchant yet must never appear here).
  if (Object.keys(merchantWhere).length === 0) return { merchant: { isNot: null } }
  return { merchant: merchantWhere }
}

export interface ComplianceListParams {
  countrySlug?   : string
  documentTypeId?: string
  search?        : string
  withinDays?    : number
  page?          : number
  pageSize?      : number
}

const documentInclude = {
  documentType: { select: { id: true, name: true, expiryWarningDays: true } },
  merchant: { select: { id: true, legalBusinessName: true, countryId: true, status: true } },
} as const

/*
 * Documents approaching expiry, across every merchant the actor can see.
 * Uses a flat `withinDays` lookahead (default DEFAULT_EXPIRY_LOOKAHEAD_DAYS)
 * rather than each document type's own expiryWarningDays — a per-type SQL
 * window isn't worth the complexity for a cross-merchant list; the
 * single-merchant compliance summary (getMerchantAccount) uses the precise
 * per-type window instead, where the dataset is small enough to filter
 * in application code.
 */
export async function getExpiringDocuments(scope: AdminScopeContext, params: ComplianceListParams = {}) {
  const { withinDays = DEFAULT_EXPIRY_LOOKAHEAD_DAYS, page = 1, pageSize = 20 } = params
  const countryId = params.countrySlug ? await getCountryIdFromSlug(params.countrySlug, scope) : undefined
  const skip = (page - 1) * pageSize

  const now     = new Date()
  const horizon = new Date(now.getTime() + withinDays * 24 * 60 * 60 * 1000)

  const where = {
    ...buildDocumentMerchantScopeFilter(scope, countryId),
    supersededAt: null,
    status      : DocumentStatus.APPROVED,
    expiryDate  : { gte: now, lte: horizon },
  }

  const [documents, total] = await Promise.all([
    prisma.merchantDocument.findMany({
      where, skip, take: pageSize,
      orderBy: { expiryDate: "asc" },
      include: documentInclude,
    }),
    prisma.merchantDocument.count({ where }),
  ])

  return { documents, total, page, pageSize, totalPages: Math.ceil(total / pageSize), withinDays }
}

/*
 * Documents already past expiry. Matches on expiryDate directly rather
 * than relying solely on DocumentStatus.EXPIRED, so this stays correct
 * even if the expiry job (admin-document-expiry cron) hasn't run yet or
 * is temporarily disabled — status is a cache of this, not the source
 * of truth for "is this expired".
 */
export async function getExpiredDocuments(scope: AdminScopeContext, params: ComplianceListParams = {}) {
  const { page = 1, pageSize = 20 } = params
  const countryId = params.countrySlug ? await getCountryIdFromSlug(params.countrySlug, scope) : undefined
  const skip = (page - 1) * pageSize
  const now  = new Date()

  const where = {
    ...buildDocumentMerchantScopeFilter(scope, countryId),
    supersededAt: null,
    status      : { in: [DocumentStatus.APPROVED, DocumentStatus.EXPIRED] },
    expiryDate  : { lt: now },
  }

  const [documents, total] = await Promise.all([
    prisma.merchantDocument.findMany({
      where, skip, take: pageSize,
      orderBy: { expiryDate: "asc" },
      include: documentInclude,
    }),
    prisma.merchantDocument.count({ where }),
  ])

  return { documents, total, page, pageSize, totalPages: Math.ceil(total / pageSize) }
}

//* Unified cross-merchant compliance list — powers /merchants/compliance.
//* getExpiringDocuments/getExpiredDocuments above stay as-is (still routed,
//* kept for API stability); this covers a strictly larger problem (adds
//* MISSING-document detection, which has no MerchantDocument row to query at
//* all, plus severity/grace-period/waiver overlay) so it's a separate
//* computation rather than a wrapper around either.

export type ComplianceIssueStatus = "MISSING" | "EXPIRED" | "EXPIRING_SOON" | "WAIVED"
export type ComplianceIssueKind   = "MISSING" | "EXPIRED" | "EXPIRING_SOON"

export interface ComplianceCaseInfo {
  id                    : string
  status                : "OPEN" | "CLAIMED" | "ESCALATED" | "RESOLVED" | "WAIVED"
  /** When this case was first opened — powers the age/SLA indicator on /merchants/compliance (Roadmap Phase 2, CLAUDE.md). */
  createdAt             : Date
  assignedReviewerId    : string | null
  assignedReviewerName  : string | null
  assignedAt            : Date | null
  escalatedByAdminId    : string | null
  escalatedByAdminName  : string | null
  escalatedAt           : Date | null
  escalationReason      : string | null
  /** True only while the CURRENT assignment was claimed directly out of the open escalation pool — gates whether the current owner may escalate again. See MerchantComplianceCase's schema comment. */
  claimedFromEscalation : boolean
}

export interface ComplianceIssueRow {
  /** A real MerchantDocument id, or `missing:{merchantId}:{documentTypeId}` — there is no row to key by for a MISSING issue. */
  id           : string
  issueStatus  : ComplianceIssueStatus
  /** The original trigger kind — stable even once issueStatus flips to WAIVED, since that's what MerchantComplianceCase.issueType keys on. */
  caseKind     : ComplianceIssueKind
  severity     : DocumentComplianceSeverity
  /** Past expiry but still within the document type's gracePeriodDays — a softer variant of EXPIRED, not its own top-level status. */
  inGracePeriod: boolean
  expiryDate   : Date | null
  documentType : { id: string; name: string }
  merchant       : { id: string; legalBusinessName: string; countryId: string; status: string }
  waiver?      : { id: string; reason: string; expiresAt: Date; grantedByAdminId: string }
  /** The claim/escalate workflow case for this issue, if one has been opened yet — see admin.merchant.compliance-case.service.ts. */
  case?        : ComplianceCaseInfo
}

export interface ComplianceOverviewParams extends ComplianceListParams {
  /** Omit for every status combined. */
  status?: ComplianceIssueStatus
  /** "mine" | "unclaimed" | "escalated" — same semantics as listApplications' queue filter, layered on top of status. */
  queue? : string
  actorId?: string
}

const SEVERITY_RANK: Record<DocumentComplianceSeverity, number> = { CRITICAL: 0, MEDIUM: 1, LOW: 2 }
const STATUS_RANK: Record<ComplianceIssueStatus, number> = { EXPIRED: 0, MISSING: 1, EXPIRING_SOON: 2, WAIVED: 3 }

interface DetectParams {
  countryId?     : string
  documentTypeId?: string
  search?        : string
  /** Restrict to exactly one merchant — used by getMerchantComplianceIssues (the merchant detail page's Compliance section). Scope/ownership must already be asserted by the caller when this is set. */
  merchantId?      : string
}

/*
 * The shared detection core — every MISSING/EXPIRED/EXPIRING_SOON
 * candidate (with active waivers already overlaid as WAIVED), unsorted
 * and unpaginated. Used by both getComplianceOverview (cross-merchant,
 * bounded scan) and getMerchantComplianceIssues (one merchant, no scan cap
 * needed). Splitting this out is what fixed a real bug: the merchant
 * detail page's Compliance section used to only ever look at documents
 * that already existed, so a merchant missing a required document entirely
 * showed "no compliance issues" — same blind spot getComplianceOverview
 * had before MISSING detection existed.
 */
export async function detectComplianceCandidates(scope: AdminScopeContext, params: DetectParams): Promise<ComplianceIssueRow[]> {
  const { countryId, documentTypeId, search, merchantId } = params
  const now = new Date()

  //* 1. Document-based candidates (EXPIRED / EXPIRING_SOON) — classified
  //* precisely per document type's own expiryWarningDays/gracePeriodDays.
  const rawDocs = await prisma.merchantDocument.findMany({
    where: {
      ...(merchantId ? { merchantId } : buildDocumentMerchantScopeFilter(scope, countryId, search)),
      supersededAt: null,
      expiryDate  : { not: null },
      status      : { in: [DocumentStatus.APPROVED, DocumentStatus.EXPIRED] },
      ...(documentTypeId ? { documentTypeId } : {}),
    },
    take: merchantId ? undefined : MAX_COMPLIANCE_DOCUMENT_SCAN,
    orderBy: { expiryDate: "asc" },
    include: {
      documentType: { select: { id: true, name: true, expiryWarningDays: true, gracePeriodDays: true, complianceSeverity: true } },
      merchant: { select: { id: true, legalBusinessName: true, countryId: true, status: true } },
    },
  })

  const docIssues: ComplianceIssueRow[] = []
  for (const doc of rawDocs) {
    if (!doc.merchant || !doc.expiryDate) continue
    const expiryDate = doc.expiryDate
    let issueStatus: ComplianceIssueStatus | null = null
    let inGracePeriod = false
    if (expiryDate >= now) {
      const warnFrom = new Date(expiryDate.getTime() - doc.documentType.expiryWarningDays * 86_400_000)
      if (now >= warnFrom) issueStatus = "EXPIRING_SOON"
    } else {
      const graceUntil = new Date(expiryDate.getTime() + doc.documentType.gracePeriodDays * 86_400_000)
      inGracePeriod = now <= graceUntil
      issueStatus = "EXPIRED"
    }
    if (!issueStatus) continue
    docIssues.push({
      id: doc.id, issueStatus, caseKind: issueStatus, severity: doc.documentType.complianceSeverity, inGracePeriod,
      expiryDate, documentType: { id: doc.documentType.id, name: doc.documentType.name }, merchant: doc.merchant,
    })
  }

  //* 2. MISSING candidates — merchant x required-document-type diff. Reuses
  //* the merchant module's own requirement resolver (getAllowedDocumentTypes)
  //* rather than re-deriving "no DocumentTypeMerchantType rows = required for
  //* every merchant type in the country" here — same rule the live
  //* onboarding flow already enforces (merchant.document.service.ts).
  const scanMerchants = await prisma.merchantAccount.findMany({
    where: merchantId
      ? { id: merchantId, deletedAt: null }
      : {
          deletedAt: null,
          ...buildMerchantScopeFilter(scope, countryId),
          ...(search ? { legalBusinessName: { contains: search, mode: "insensitive" } } : {}),
        },
    take: merchantId ? undefined : MAX_COMPLIANCE_MERCHANT_SCAN,
    select: { id: true, legalBusinessName: true, countryId: true, merchantTypeId: true, status: true },
  })

  const missingIssues: ComplianceIssueRow[] = []
  if (scanMerchants.length > 0) {
    const requiredCache = new Map<string, Awaited<ReturnType<typeof getAllowedDocumentTypes>>>()
    const requiredIdSet = new Set<string>()
    for (const v of scanMerchants) {
      const cacheKey = `${v.countryId}:${v.merchantTypeId}`
      if (!requiredCache.has(cacheKey)) {
        requiredCache.set(cacheKey, await getAllowedDocumentTypes({ countryId: v.countryId, merchantTypeId: v.merchantTypeId }))
      }
      for (const dt of requiredCache.get(cacheKey)!) {
        const isRequired = dt.isRequired && (dt.merchantTypeConfigs.length === 0 || dt.merchantTypeConfigs[0]!.isRequired)
        if (isRequired) requiredIdSet.add(dt.id)
      }
    }

    const requiredIds = documentTypeId ? [documentTypeId].filter((id) => requiredIdSet.has(id)) : [...requiredIdSet]
    const satisfiedRows = requiredIds.length > 0
      ? await prisma.merchantDocument.findMany({
          where: {
            merchantId: { in: scanMerchants.map((v) => v.id) },
            documentTypeId: { in: requiredIds },
            supersededAt: null,
            status: DocumentStatus.APPROVED,
          },
          select: { merchantId: true, documentTypeId: true },
        })
      : []
    const satisfied = new Set(satisfiedRows.map((r) => `${r.merchantId}|${r.documentTypeId}`))

    for (const v of scanMerchants) {
      const allowed = requiredCache.get(`${v.countryId}:${v.merchantTypeId}`)!
      for (const dt of allowed) {
        const isRequired = dt.isRequired && (dt.merchantTypeConfigs.length === 0 || dt.merchantTypeConfigs[0]!.isRequired)
        if (!isRequired) continue
        if (documentTypeId && dt.id !== documentTypeId) continue
        // Rollout window not reached yet — see DocumentTypeConfig.enforcedFrom.
        if (dt.enforcedFrom && dt.enforcedFrom > now) continue
        if (satisfied.has(`${v.id}|${dt.id}`)) continue
        missingIssues.push({
          id: `missing:${v.id}:${dt.id}`,
          issueStatus: "MISSING",
          caseKind: "MISSING",
          severity: dt.complianceSeverity,
          inGracePeriod: false,
          expiryDate: null,
          documentType: { id: dt.id, name: dt.name },
          merchant: { id: v.id, legalBusinessName: v.legalBusinessName, countryId: v.countryId, status: v.status },
        })
      }
    }
  }

  //* 3. Waivers — overlay onto whichever candidates they match. A waived
  //* issue is excluded from the urgent counts, but not deleted from the
  //* list — it stays visible (and auditable) under the Waived tab.
  const allCandidates = [...docIssues, ...missingIssues]
  const merchantIdsInvolved = [...new Set(allCandidates.map((c) => c.merchant.id))]
  const activeWaivers = merchantIdsInvolved.length > 0
    ? await prisma.merchantComplianceWaiver.findMany({
        where: { merchantId: { in: merchantIdsInvolved }, revokedAt: null, expiresAt: { gt: now } },
        select: { id: true, merchantId: true, documentTypeId: true, reason: true, expiresAt: true, grantedByAdminId: true },
      })
    : []
  const waiverByKey = new Map(activeWaivers.map((w) => [`${w.merchantId}|${w.documentTypeId}`, w]))

  for (const c of allCandidates) {
    const waiver = waiverByKey.get(`${c.merchant.id}|${c.documentType.id}`)
    if (waiver) {
      c.issueStatus = "WAIVED"
      c.waiver = waiver
    }
  }

  return allCandidates
}

/*
 * Overlays claim/escalate workflow state (MerchantComplianceCase) onto
 * candidates that already have one — joined on (merchantId, documentTypeId,
 * caseKind), the same triple claimComplianceCase/escalateComplianceCase
 * key on. Only non-RESOLVED cases are considered live; a resolved case
 * simply isn't attached (the issue itself wouldn't still be a live
 * candidate if it were truly fixed — reconciliation keeps these in sync,
 * see jobs/merchant/compliance-case-sync.job.ts).
 */
export async function attachCaseInfo(candidates: ComplianceIssueRow[]): Promise<void> {
  if (candidates.length === 0) return
  const merchantIds = [...new Set(candidates.map((c) => c.merchant.id))]

  const cases = await prisma.merchantComplianceCase.findMany({
    where: { merchantId: { in: merchantIds }, status: { not: "RESOLVED" } },
    select: {
      id: true, merchantId: true, documentTypeId: true, issueType: true, status: true, createdAt: true,
      assignedReviewerId: true, assignedAt: true,
      escalatedByAdminId: true, escalatedAt: true, escalationReason: true, claimedFromEscalation: true,
    },
  })
  if (cases.length === 0) return

  const adminIds = [...new Set(cases.flatMap((c) => [c.assignedReviewerId, c.escalatedByAdminId]).filter((id): id is string => !!id))]
  const adminNameById = adminIds.length > 0
    ? new Map(
        (await prisma.adminUser.findMany({ where: { id: { in: adminIds } }, select: { id: true, firstName: true, lastName: true } }))
          .map((a) => [a.id, `${a.firstName} ${a.lastName}`.trim()]),
      )
    : new Map<string, string>()

  const caseByKey = new Map(cases.map((c) => [`${c.merchantId}|${c.documentTypeId}|${c.issueType}`, c]))

  for (const c of candidates) {
    const kase = caseByKey.get(`${c.merchant.id}|${c.documentType.id}|${c.caseKind}`)
    if (!kase) continue
    c.case = {
      id: kase.id, status: kase.status, createdAt: kase.createdAt,
      assignedReviewerId: kase.assignedReviewerId, assignedReviewerName: kase.assignedReviewerId ? adminNameById.get(kase.assignedReviewerId) ?? null : null,
      assignedAt: kase.assignedAt,
      escalatedByAdminId: kase.escalatedByAdminId, escalatedByAdminName: kase.escalatedByAdminId ? adminNameById.get(kase.escalatedByAdminId) ?? null : null,
      escalatedAt: kase.escalatedAt, escalationReason: kase.escalationReason,
      claimedFromEscalation: kase.claimedFromEscalation,
    }
  }
}

function sortByUrgency(candidates: ComplianceIssueRow[]): ComplianceIssueRow[] {
  return [...candidates].sort((a, b) => {
    const statusDiff = STATUS_RANK[a.issueStatus] - STATUS_RANK[b.issueStatus]
    if (statusDiff !== 0) return statusDiff
    const sevDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
    if (sevDiff !== 0) return sevDiff
    return (a.expiryDate?.getTime() ?? Infinity) - (b.expiryDate?.getTime() ?? Infinity)
  })
}

/*
 * Shared detect+filter core behind both getComplianceOverview (paginated,
 * for the page) and exportComplianceIssuesCsv (unpaginated, for VM-P2-01's
 * CSV export) — same bounded scan, same queue/status filtering, same
 * urgency sort; the only difference is whether the caller slices a page
 * off the end or takes the whole filtered list.
 */
export async function detectAndFilterCandidates(
  scope : AdminScopeContext,
  params: Omit<ComplianceOverviewParams, "page" | "pageSize">,
): Promise<{ filtered: ComplianceIssueRow[]; queued: ComplianceIssueRow[] }> {
  const { status, countrySlug, documentTypeId, search, queue, actorId } = params
  const countryId = countrySlug ? await getCountryIdFromSlug(countrySlug, scope) : undefined

  const allCandidates = await detectComplianceCandidates(scope, { countryId, documentTypeId, search })
  await attachCaseInfo(allCandidates)

  // Same three-pill semantics as listApplications' queue filter — "mine",
  // "unclaimed" (never assigned AND never escalated), "escalated"
  // (escalatedByAdminId set, regardless of whether it's since been
  // claimed from the pool — it stays visible under this pill).
  // "escalated_unclaimed" is narrower still — escalated AND still sitting
  // in the open pool (nobody's claimed it back out yet) — used only to
  // power the Escalated tab's notification dot, not a tab of its own: an
  // escalated case someone already claimed isn't "pick this up if you
  // choose" any more (2026-08-27, user-requested — see CLAUDE.md).
  const queued =
    queue === "mine" && actorId    ? allCandidates.filter((c) => c.case?.assignedReviewerId === actorId)
    : queue === "unclaimed"        ? allCandidates.filter((c) => !c.case?.assignedReviewerId && !c.case?.escalatedByAdminId)
    : queue === "escalated"        ? allCandidates.filter((c) => !!c.case?.escalatedByAdminId)
    : queue === "escalated_unclaimed" ? allCandidates.filter((c) => !!c.case?.escalatedByAdminId && !c.case?.assignedReviewerId)
    : allCandidates

  return { filtered: sortByUrgency(status ? queued.filter((c) => c.issueStatus === status) : queued), queued }
}

/*
 * Cross-merchant, filtered, paginated — powers /merchants/compliance. Computed
 * in application code over a bounded scan (MAX_COMPLIANCE_*_SCAN), not
 * paginated in SQL — a MISSING issue has no row to paginate over in the
 * first place. Fine at admin-tool scale; see the constants' comment for
 * what to do if a deployment outgrows it.
 */
export async function getComplianceOverview(scope: AdminScopeContext, params: ComplianceOverviewParams = {}) {
  const { page = 1, pageSize = 20 } = params
  const { filtered, queued } = await detectAndFilterCandidates(scope, params)
  const total = filtered.length
  const skip  = (page - 1) * pageSize

  // Stat-card counts respect the queue narrowing (same reasoning as
  // listApplications' status cards) so they stay consistent with what the
  // table below actually shows — but not the status-tab filter itself,
  // since the tabs' whole job is to show each other's counts.
  return {
    issues: filtered.slice(skip, skip + pageSize),
    total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)),
    missingCount : queued.filter((c) => c.issueStatus === "MISSING").length,
    expiredCount : queued.filter((c) => c.issueStatus === "EXPIRED").length,
    expiringCount: queued.filter((c) => c.issueStatus === "EXPIRING_SOON").length,
    waivedCount  : queued.filter((c) => c.issueStatus === "WAIVED").length,
    affectedMerchantCount: new Set(queued.filter((c) => c.issueStatus !== "WAIVED").map((c) => c.merchant.id)).size,
  }
}

//* ─── Merchant-grouped view (compliance ownership rework) ───────────────────
//* /merchants/compliance groups by merchant rather than listing every issue
//* flat — the point being a single admin can see (and eventually "Claim
//* all") everything affecting one merchant, without collapsing the
//* per-issue severity/SLA/waiver mechanics that stay issue-grained on
//* purpose (see CLAUDE.md's compliance-ownership decision). Built over the
//* exact same filtered/queued candidate set as getComplianceOverview, just
//* aggregated by merchant.id instead of paginated flat.

export interface ComplianceMerchantGroup {
  merchant       : { id: string; legalBusinessName: string; countryId: string; status: string }
  issueCount   : number
  worstSeverity: DocumentComplianceSeverity
  hasEscalated : boolean
  hasUnclaimed : boolean
  /** Folded in from getOperationalIssuesForScope — see that function's comment. */
  hasMissingPayoutAccount: boolean
}

export async function getMerchantComplianceGroups(scope: AdminScopeContext, params: ComplianceOverviewParams = {}) {
  const { page = 1, pageSize = 20 } = params
  const countryId = params.countrySlug ? await getCountryIdFromSlug(params.countrySlug, scope) : undefined
  const [{ filtered, queued }, operationalByMerchant] = await Promise.all([
    detectAndFilterCandidates(scope, params),
    // Only worth computing when the caller isn't narrowed to a specific
    // document type or a document-only status (MISSING/EXPIRED/EXPIRING_SOON
    // filters already can't match an operational issue) — cheap guard, not
    // a correctness requirement.
    params.documentTypeId ? Promise.resolve(new Map()) : getOperationalIssuesForScope(scope, countryId),
  ])

  const groups = new Map<string, ComplianceMerchantGroup>()
  for (const issue of filtered) {
    let g = groups.get(issue.merchant.id)
    if (!g) {
      g = { merchant: issue.merchant, issueCount: 0, worstSeverity: "LOW", hasEscalated: false, hasUnclaimed: false, hasMissingPayoutAccount: false }
      groups.set(issue.merchant.id, g)
    }
    g.issueCount++
    if (SEVERITY_RANK[issue.severity] < SEVERITY_RANK[g.worstSeverity]) g.worstSeverity = issue.severity
    if (issue.case?.escalatedByAdminId) g.hasEscalated = true
    if (!issue.case?.assignedReviewerId && !issue.case?.escalatedByAdminId) g.hasUnclaimed = true
  }
  // Fold in operational issues — a merchant whose only problem is a missing
  // payout account still needs its own row, even with zero document-based
  // issues (queue/status filters don't apply to it; it's always CRITICAL
  // and always "unclaimed" in spirit, since nothing to claim exists).
  if (!params.status || params.status === "MISSING") {
    for (const [merchantId, op] of operationalByMerchant as Map<string, { merchant: ComplianceMerchantGroup["merchant"]; hasMissingPayoutAccount: boolean }>) {
      if (!op.hasMissingPayoutAccount) continue
      let g = groups.get(merchantId)
      if (!g) {
        g = { merchant: op.merchant, issueCount: 0, worstSeverity: "LOW", hasEscalated: false, hasUnclaimed: false, hasMissingPayoutAccount: false }
        groups.set(merchantId, g)
      }
      g.issueCount++
      g.hasMissingPayoutAccount = true
      g.worstSeverity = "CRITICAL"
    }
  }

  const sorted = [...groups.values()].sort((a, b) =>
    SEVERITY_RANK[a.worstSeverity] - SEVERITY_RANK[b.worstSeverity] || b.issueCount - a.issueCount,
  )
  const total = sorted.length
  const skip  = (page - 1) * pageSize

  return {
    groups: sorted.slice(skip, skip + pageSize),
    total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)),
    missingCount : queued.filter((c) => c.issueStatus === "MISSING").length,
    expiredCount : queued.filter((c) => c.issueStatus === "EXPIRED").length,
    expiringCount: queued.filter((c) => c.issueStatus === "EXPIRING_SOON").length,
    waivedCount  : queued.filter((c) => c.issueStatus === "WAIVED").length,
    affectedMerchantCount: total,
  }
}

/*
 * Roadmap VM-P2-01 (CLAUDE.md) — CSV export of the compliance issue list
 * for a regulator hand-off. Same filters as the page, no pagination (the
 * whole filtered set, still bounded by the same scan caps as everything
 * else in this file) — a CSV export is exactly the case where "give me
 * everything that matches" is the right behavior, unlike the paginated UI.
 */
export async function exportComplianceIssuesCsv(scope: AdminScopeContext, params: Omit<ComplianceOverviewParams, "page" | "pageSize"> = {}): Promise<string> {
  const { filtered } = await detectAndFilterCandidates(scope, params)
  return toCsv(filtered.map((c) => ({
    merchant        : c.merchant.legalBusinessName,
    merchantStatus  : c.merchant.status,
    documentType  : c.documentType.name,
    issueStatus   : c.issueStatus,
    severity      : c.severity,
    inGracePeriod : c.inGracePeriod,
    expiryDate    : c.expiryDate ? c.expiryDate.toISOString().slice(0, 10) : "",
    caseStatus    : c.case?.status ?? "",
    assignedTo    : c.case?.assignedReviewerName ?? "",
    escalatedBy   : c.case?.escalatedByAdminName ?? "",
    waived        : c.waiver ? "true" : "false",
    waiverReason  : c.waiver?.reason ?? "",
    waiverExpires : c.waiver?.expiresAt ? c.waiver.expiresAt.toISOString().slice(0, 10) : "",
  })), [
    { key: "merchant",        label: "Merchant" },
    { key: "merchantStatus",  label: "Merchant Status" },
    { key: "documentType",  label: "Document Type" },
    { key: "issueStatus",   label: "Issue Status" },
    { key: "severity",      label: "Severity" },
    { key: "inGracePeriod", label: "In Grace Period" },
    { key: "expiryDate",    label: "Expiry Date" },
    { key: "caseStatus",    label: "Case Status" },
    { key: "assignedTo",    label: "Assigned To" },
    { key: "escalatedBy",   label: "Escalated By" },
    { key: "waived",        label: "Waived" },
    { key: "waiverReason",  label: "Waiver Reason" },
    { key: "waiverExpires", label: "Waiver Expires" },
  ])
}

/*
 * One merchant's compliance issues — powers the merchant detail page's
 * Compliance section (see admin.merchant.service.ts's getMerchantAccount) and
 * the sidebar's "does my scope have open issues" check. Same detection
 * core as getComplianceOverview, just pinned to one merchant and unbounded
 * (no scan cap needed for a single merchant's own required-document set).
 */
export async function getMerchantComplianceIssues(merchantId: string, scope: AdminScopeContext): Promise<ComplianceIssueRow[]> {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { id: true, countryId: true, deletedAt: true },
  })
  if (!merchant || merchant.deletedAt) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  if (!scope.isGlobal && !scope.countryIds.includes(merchant.countryId)) {
    throw new ApiError(403, "This merchant is outside your scope", "SCOPE_FORBIDDEN")
  }

  const candidates = await detectComplianceCandidates(scope, { merchantId })
  await attachCaseInfo(candidates)
  return sortByUrgency(candidates)
}

/*
 * Full picture for /merchants/compliance/[merchantId] — merchant header info +
 * issues + operational, in one call. Re-checks scope through
 * getMerchantComplianceIssues/getMerchantOperationalIssues rather than
 * threading trust between functions — a little redundant (the merchant
 * gets fetched three times total), same "each function re-verifies its
 * own scope" convention already used throughout this module.
 */
export async function getMerchantComplianceDetail(merchantId: string, scope: AdminScopeContext) {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { id: true, legalBusinessName: true, countryId: true, status: true, deletedAt: true },
  })
  if (!merchant || merchant.deletedAt) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  if (!scope.isGlobal && !scope.countryIds.includes(merchant.countryId)) {
    throw new ApiError(403, "This merchant is outside your scope", "SCOPE_FORBIDDEN")
  }

  const [issues, operational] = await Promise.all([
    getMerchantComplianceIssues(merchantId, scope),
    getMerchantOperationalIssues(merchantId, scope),
  ])

  return {
    merchant: { id: merchant.id, legalBusinessName: merchant.legalBusinessName, countryId: merchant.countryId, status: merchant.status },
    issues, operational,
  }
}

//* ─── Operational issues (missing payout account) ──────────────────────────
//* Deliberately NOT a MerchantComplianceCase — that model's documentTypeId is
//* a required, cascading FK (see CLAUDE.md's compliance-ownership decision
//* for the full reasoning); a payout account isn't a document and forcing
//* it through that schema would mean a fake DocumentTypeConfig row. This
//* is a plain computed check instead: active merchant, zero VERIFIED payout
//* accounts. No claim/waive workflow — there's nothing to claim, the fix
//* is entirely the merchant's own action (add + get a payout account
//* verified); an admin's only lever here is a nudge.

export interface MerchantOperationalIssues {
  hasMissingPayoutAccount: boolean
}

export async function getMerchantOperationalIssues(merchantId: string, scope: AdminScopeContext): Promise<MerchantOperationalIssues> {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { id: true, countryId: true, status: true, deletedAt: true },
  })
  if (!merchant || merchant.deletedAt) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  if (!scope.isGlobal && !scope.countryIds.includes(merchant.countryId)) {
    throw new ApiError(403, "This merchant is outside your scope", "SCOPE_FORBIDDEN")
  }
  if (merchant.status !== MerchantStatus.ACTIVE) return { hasMissingPayoutAccount: false }

  const verified = await prisma.merchantPayoutAccount.findFirst({
    where : { merchantId, deletedAt: null, verificationStatus: PayoutVerificationStatus.VERIFIED },
    select: { id: true },
  })
  return { hasMissingPayoutAccount: !verified }
}

/*
 * Cross-merchant version, folded into getMerchantComplianceGroups. Bounded the
 * same way as the document/missing scan (MAX_COMPLIANCE_MERCHANT_SCAN) — a
 * single findMany with a nested payoutAccounts filter, not N+1.
 */
export async function getOperationalIssuesForScope(
  scope: AdminScopeContext, countryId?: string,
): Promise<Map<string, { merchant: { id: string; legalBusinessName: string; countryId: string; status: string }; hasMissingPayoutAccount: boolean }>> {
  const merchants = await prisma.merchantAccount.findMany({
    where: {
      deletedAt: null,
      status: MerchantStatus.ACTIVE,
      ...buildMerchantScopeFilter(scope, countryId),
    },
    take  : MAX_COMPLIANCE_MERCHANT_SCAN,
    select: {
      id: true, legalBusinessName: true, countryId: true, status: true,
      payoutAccounts: { where: { deletedAt: null, verificationStatus: PayoutVerificationStatus.VERIFIED }, select: { id: true }, take: 1 },
    },
  })

  const map = new Map<string, { merchant: { id: string; legalBusinessName: string; countryId: string; status: string }; hasMissingPayoutAccount: boolean }>()
  for (const v of merchants) {
    if (v.payoutAccounts.length > 0) continue
    map.set(v.id, { merchant: { id: v.id, legalBusinessName: v.legalBusinessName, countryId: v.countryId, status: v.status }, hasMissingPayoutAccount: true })
  }
  return map
}

export async function notifyMerchantAboutMissingPayoutAccount(
  merchantId  : string,
  actorId   : string,
  actorScope: AdminScopeContext,
): Promise<{ sent: boolean }> {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { id: true, countryId: true, legalBusinessName: true, businessEmail: true, deletedAt: true },
  })
  if (!merchant || merchant.deletedAt) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  if (!actorScope.isGlobal && !actorScope.countryIds.includes(merchant.countryId)) {
    throw new ApiError(403, "This merchant is outside your scope", "SCOPE_FORBIDDEN")
  }

  const subject = `Action needed: add a payout account for ${merchant.legalBusinessName}`
  const text = "Your merchant account is active, but you don't have a verified payout account on file yet — you can't receive payouts until you add one. Add a bank, mobile money, or wallet account from your dashboard's payout settings."
  // No branded template for this yet (unlike buildComplianceNoticeEmail) —
  // this is a single plain nudge, not worth a template file until a
  // second operational-issue type needs the same treatment.
  const html = `<p>${text}</p>`

  const [{ sent }] = await Promise.all([
    sendEmail({ to: merchant.businessEmail, subject, html, text }),
    prisma.merchantNotification.create({
      data: { merchantId, type: "PAYOUT_ACCOUNT_MISSING", title: subject, message: text, metadata: {} },
    }),
  ])

  auditService.log({
    adminUserId: actorId,
    action     : "merchant_compliance.payout_account_missing_notified",
    entityType : "MerchantAccount",
    entityId   : merchantId,
    changes    : { after: { emailSent: sent } },
  })

  return { sent }
}

/*
 * A lightweight "does this admin's own country have any open compliance
 * issue" check — powers the sidebar's Compliance nav dot. Deliberately
 * reads MerchantComplianceCase (cheap, indexed) rather than re-running full
 * detection on every page load — this is exactly what the persistent case
 * table is for. Country-scoped-only (see SidebarNav / getAdminSession): a
 * global admin always has issues somewhere, so the nudge wouldn't mean
 * anything for them the way it does for a country team watching their own
 * patch. Freshness follows the reconciliation job's cadence, not
 * real-time — appropriate for a "subtle glow," not a live counter.
 */
/*
 * Deliberately OPEN (unclaimed) or ESCALATED only — not CLAIMED. A claimed
 * case already has an owner working it, so it isn't a "something needs
 * your team's attention" nudge the way an unclaimed or escalated one is
 * (2026-08-27 refinement, user-requested — see CLAUDE.md).
 */
export async function hasOpenComplianceIssuesForCountries(countryIds: string[]): Promise<boolean> {
  if (countryIds.length === 0) return false
  const openCase = await prisma.merchantComplianceCase.findFirst({
    where : { status: { in: ["OPEN", "ESCALATED"] }, merchant: { countryId: { in: countryIds } } },
    select: { id: true },
  })
  return !!openCase
}

//* ─── Notify (phase 3) ────────────────────────────────────────────────────
//* Repeatable, unlike suspend — the same issue can be notified about more
//* than once (a reminder), and notifying different merchants for different
//* issues obviously doesn't collide with anything. Writes a
//* MerchantNotification (for merchant-dashboard consumption once that's
//* built) and best-effort emails the merchant — a failed/unconfigured email
//* never blocks the notification record or the audit log; see sendEmail.

const NOTIFICATION_TYPE_BY_ISSUE: Record<ComplianceIssueKind, "COMPLIANCE_MISSING_DOCUMENT" | "COMPLIANCE_EXPIRED_DOCUMENT" | "COMPLIANCE_EXPIRING_DOCUMENT"> = {
  MISSING      : "COMPLIANCE_MISSING_DOCUMENT",
  EXPIRED      : "COMPLIANCE_EXPIRED_DOCUMENT",
  EXPIRING_SOON: "COMPLIANCE_EXPIRING_DOCUMENT",
}

export async function notifyMerchantAboutComplianceIssue(
  merchantId      : string,
  documentTypeId: string,
  issueType     : ComplianceIssueKind,
  actorId       : string,
  actorScope    : AdminScopeContext,
): Promise<{ sent: boolean }> {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { id: true, countryId: true, legalBusinessName: true, businessEmail: true, deletedAt: true },
  })
  if (!merchant || merchant.deletedAt) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  if (!actorScope.isGlobal && !actorScope.countryIds.includes(merchant.countryId)) {
    throw new ApiError(403, "This merchant is outside your scope", "SCOPE_FORBIDDEN")
  }

  const documentType = await prisma.documentTypeConfig.findUnique({
    where : { id: documentTypeId },
    select: { id: true, countryId: true, name: true, complianceSeverity: true },
  })
  if (!documentType || documentType.countryId !== merchant.countryId) {
    throw new ApiError(400, "Document type does not apply to this merchant", "DOCUMENT_TYPE_MISMATCH")
  }

  // 2026-08-26 refinement (CLAUDE.md) — manage actions require the actor
  // to already be the claimed case owner, no "unclaimed = anyone" fallback.
  await assertClaimedByActor(merchantId, documentTypeId, actorId)

  // Re-derive the expiry date server-side rather than trust a client-
  // supplied one — the notify action only needs merchantId/documentTypeId/
  // issueType from the caller, everything else comes from the DB.
  let expiryDate: Date | null = null
  if (issueType !== "MISSING") {
    const doc = await prisma.merchantDocument.findFirst({
      where  : { merchantId, documentTypeId, supersededAt: null, status: { in: [DocumentStatus.APPROVED, DocumentStatus.EXPIRED] }, expiryDate: { not: null } },
      orderBy: { expiryDate: "asc" },
      select : { expiryDate: true },
    })
    expiryDate = doc?.expiryDate ?? null
  }

  const { subject, html, text } = buildComplianceNoticeEmail({
    businessName: merchant.legalBusinessName,
    documentTypeName: documentType.name,
    issueType, severity: documentType.complianceSeverity, expiryDate,
  })

  const [{ sent }] = await Promise.all([
    sendEmail({ to: merchant.businessEmail, subject, html, text }),
    prisma.merchantNotification.create({
      data: {
        merchantId,
        type   : NOTIFICATION_TYPE_BY_ISSUE[issueType],
        title  : subject,
        message: text,
        metadata: { documentTypeId, documentTypeName: documentType.name, issueType, severity: documentType.complianceSeverity },
      },
    }),
    // Best-effort — a case may not exist yet (nobody's claimed/escalated
    // this issue), in which case there's nothing to bump.
    prisma.merchantComplianceCase.updateMany({
      where: { merchantId, documentTypeId, issueType, status: { in: ["OPEN", "CLAIMED", "ESCALATED"] } },
      data : { notifiedCount: { increment: 1 }, lastNotifiedAt: new Date() },
    }),
  ])

  auditService.log({
    adminUserId: actorId,
    action     : "merchant_compliance.notified",
    entityType : "MerchantAccount",
    entityId   : merchantId,
    changes    : { after: { documentTypeId, documentTypeName: documentType.name, issueType, emailSent: sent } },
  })

  return { sent }
}

//* ─── Waivers (phase 3) ───────────────────────────────────────────────────
//* An admin-granted exception on one merchant+documentType compliance issue —
//* suppresses it from the urgent counts until expiresAt, without faking the
//* underlying document as approved. See MerchantComplianceWaiver in schema.prisma.

export async function createComplianceWaiver(
  merchantId      : string,
  documentTypeId: string,
  input         : { reason: string; expiresAt: Date },
  actorId       : string,
  actorScope    : AdminScopeContext,
) {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { id: true, countryId: true, deletedAt: true },
  })
  if (!merchant || merchant.deletedAt) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  if (!actorScope.isGlobal && !actorScope.countryIds.includes(merchant.countryId)) {
    throw new ApiError(403, "This merchant is outside your scope", "SCOPE_FORBIDDEN")
  }

  const documentType = await prisma.documentTypeConfig.findUnique({
    where : { id: documentTypeId },
    select: { id: true, countryId: true, name: true },
  })
  if (!documentType || documentType.countryId !== merchant.countryId) {
    throw new ApiError(400, "Document type does not apply to this merchant", "DOCUMENT_TYPE_MISMATCH")
  }
  if (!input.reason.trim()) throw new ApiError(400, "reason is required", "MISSING_FIELDS")
  if (input.expiresAt <= new Date()) throw new ApiError(400, "Waiver expiry must be in the future", "INVALID_EXPIRY")

  // 2026-08-26 refinement (CLAUDE.md) — must already be the claimed owner.
  await assertClaimedByActor(merchantId, documentTypeId, actorId)

  const waiver = await prisma.merchantComplianceWaiver.create({
    data: { merchantId, documentTypeId, reason: input.reason, expiresAt: input.expiresAt, grantedByAdminId: actorId },
  })

  auditService.log({
    adminUserId: actorId,
    action     : "merchant_compliance.waived",
    entityType : "MerchantComplianceWaiver",
    entityId   : waiver.id,
    changes    : { after: { merchantId, documentTypeId, documentTypeName: documentType.name, expiresAt: input.expiresAt, reason: input.reason } },
  })

  return waiver
}

export async function revokeComplianceWaiver(
  waiverId  : string,
  reason    : string | undefined,
  actorId   : string,
  actorScope: AdminScopeContext,
) {
  const waiver = await prisma.merchantComplianceWaiver.findUnique({
    where  : { id: waiverId },
    include: { merchant: { select: { id: true, countryId: true } } },
  })
  if (!waiver) throw new ApiError(404, "Waiver not found", "NOT_FOUND")
  if (!actorScope.isGlobal && !actorScope.countryIds.includes(waiver.merchant.countryId)) {
    throw new ApiError(403, "This merchant is outside your scope", "SCOPE_FORBIDDEN")
  }
  if (waiver.revokedAt) throw new ApiError(400, "Waiver already revoked", "ALREADY_REVOKED")

  // 2026-08-26 refinement (CLAUDE.md) — must already be the claimed owner
  // of whatever case currently exists for this merchant+documentType (the
  // case is WAIVED at this point, not RESOLVED, so assertClaimedByActor's
  // "most recent non-RESOLVED case" lookup finds it correctly).
  await assertClaimedByActor(waiver.merchantId, waiver.documentTypeId, actorId)

  const updated = await prisma.merchantComplianceWaiver.update({
    where: { id: waiverId },
    data : { revokedAt: new Date(), revokedByAdminId: actorId, revokedReason: reason },
  })

  auditService.log({
    adminUserId: actorId,
    action     : "merchant_compliance.waiver_revoked",
    entityType : "MerchantComplianceWaiver",
    entityId   : waiverId,
    changes    : { after: { reason } },
  })

  return updated
}

