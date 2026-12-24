/*
 * Documents and compliance (merchant Part 3): the Go backend's contract, for
 * the ERP and the merchant portal. The server resolves what is asked for, where
 * each document stands and what the viewer may do; a client shows it.
 *
 * Files travel by `uploadId`, never by storage key: the server gives the id
 * with a one-off upload address, then reads and seals the file itself.
 */
import type { DocumentStatus } from "../enums/document"

export type ComplianceDocumentScope = "MERCHANT" | "OUTLET"
/** CITY is legacy: a type that still has it must be given another scope before it can be asked for. */
export type DocumentTypeScope       = ComplianceDocumentScope | "PAYOUT_ACCOUNT" | "CITY"
export type ComplianceSeverity      = "LOW" | "MEDIUM" | "CRITICAL"
export type VerificationMethod      = "MANUAL" | "EXTERNAL" | "HYBRID"
export type EnforcementAction       = "WARN" | "RESTRICT_ORDERS" | "SUSPEND_OUTLET" | "SUSPEND_MERCHANT"
export type OutletDocumentSeverity  = ComplianceSeverity

//* ─── What is asked for ──────────────────────────────────────────────────────

export interface RequirementRef { id: string; name: string }

/** One version of one requirement. Versions are never changed: an edit adds the next one. */
export interface RequirementRule {
  id                : string
  ruleId            : string
  version           : number
  /** null means every one. */
  city              : RequirementRef | null
  merchantType      : RequirementRef | null
  operatingFormat   : RequirementRef | null
  isRequired        : boolean
  legallyMandatory  : boolean
  verificationMethod: VerificationMethod
  severity          : ComplianceSeverity
  requiresExpiry    : boolean
  expiryWarningDays : number
  gracePeriodDays   : number
  enforcementAction : EnforcementAction
  effectiveFrom     : string
  effectiveTo       : string | null
  state             : "IN_FORCE" | "SCHEDULED" | "ENDED" | "CANCELLED"
  changeReason      : string | null
  createdByName     : string | null
  createdAt         : string
}

export interface DocumentTypeConfig {
  id                : string
  name              : string
  code              : string
  description       : string | null
  scope             : DocumentTypeScope
  countryId         : string
  instructions      : string | null
  sampleUrl         : string | null
  status            : "ACTIVE" | "INACTIVE" | "DEPRECATED" | "ARCHIVED"
  deactivatedAt     : string | null
  deactivationReason: string | null
  deactivatedByName : string | null
  createdAt         : string
  updatedAt         : string
  /** Documents of this type, payout proofs included; while there are any, its scope cannot change.
   *  null: Finance could not count its proofs, so the number is unknown. */
  documentCount     : number | null
  /** In force and scheduled. */
  requirements      : RequirementRule[]
  /** Every version, only on the single-type read. */
  history?          : RequirementRule[]
}

export interface DocumentTypeListResult {
  documentTypes: DocumentTypeConfig[]
  total        : number
  page         : number
  pageSize     : number
  totalPages   : number
}

export interface RequirementTerms {
  isRequired        : boolean
  legallyMandatory  : boolean
  verificationMethod: VerificationMethod
  severity          : ComplianceSeverity
  requiresExpiry    : boolean
  expiryWarningDays : number
  gracePeriodDays   : number
  enforcementAction : EnforcementAction
  effectiveFrom?    : string
  changeReason?     : string
}

export interface AddRequirementRequest extends RequirementTerms {
  cityId?           : string
  merchantTypeId?   : string
  operatingFormatId?: string
  acknowledgedImpact?: AcknowledgedImpact
}

/** `version` is the version the edit was made from; a stale one is refused. */
export interface EditRequirementRequest extends RequirementTerms { version: number; acknowledgedImpact?: AcknowledgedImpact }
export interface EndRequirementRequest  { version: number; reason: string; acknowledgedImpact?: AcknowledgedImpact }

/**
 * What a change to the requirements does, and takes. Every route that makes one
 * (create a type, add, edit, end, activate) answers it with `?preview=true`, and
 * then changes nothing.
 */
export interface RequirementImpact {
  /** The live merchants and outlets it reaches. */
  merchants            : number
  outlets              : number
  /** Either one needs these numbers acknowledged and a justification. */
  loosensLaw           : boolean
  /** It can stop somebody it could not, or sooner. */
  tightens             : boolean
  /** It needs the legal policy permission. */
  legalPolicy          : boolean
  /** When it takes effect as asked, and the soonest it can: an earlier day is refused. */
  effectiveFrom        : string
  earliestEffectiveFrom: string
  justificationLength  : number
}

/** The numbers the admin was shown. A change since is refused. */
export interface AcknowledgedImpact { merchants: number; outlets: number }

/** What a merchant or an outlet with some facts is asked for, after the rules are put together. */
export interface ResolvedRequirement {
  documentTypeId    : string
  name              : string
  description?      : string
  instructions?     : string
  sampleUrl?        : string
  isRequired        : boolean
  legallyMandatory  : boolean
  requiresExpiry    : boolean
  verificationMethod: VerificationMethod
  severity          : ComplianceSeverity
  expiryWarningDays : number
  gracePeriodDays   : number
  enforcementAction : EnforcementAction
  /** Since when it has applied without a break, and since when with an expiry date. */
  introducedAt      : string
  expiryRequiredSince?: string
  rules             : { id: string; ruleId: string; version: number }[]
}

/** Why a set was written: at submission, for one submitted before sets were kept, by an admin, or because the applicant changed what the business or outlet is. */
export type RequirementSetReason = "SUBMISSION" | "BACKFILL" | "REEVALUATION" | "SCOPE_CHANGED"

/** What an application is judged by, frozen when it was submitted. */
export interface ApplicationRequirementSet {
  id               : string
  revision         : number
  reason           : RequirementSetReason
  resolvedAt       : string
  justification    : string | null
  reevaluatedByName: string | null
  requirements     : ResolvedRequirement[]
}

export interface RequirementChange { documentTypeId: string; name: string; change: "ADDED" | "REMOVED" | "CHANGED"; isRequired: boolean }

export interface ApplicationRequirementSets {
  sets          : ApplicationRequirementSet[]
  /** What would change if the application were judged by today's requirements. */
  pendingChanges: RequirementChange[]
}

//* ─── Documents ──────────────────────────────────────────────────────────────

/** One version of a document, as its owner sees it. */
export interface ComplianceDocument {
  id              : string
  documentTypeId  : string
  documentTypeName: string
  documentNumber  : string | null
  documentName    : string | null
  fileSize        : number
  mimeType        : string | null
  status          : DocumentStatus
  issueDate       : string | null
  expiryDate      : string | null
  uploadedAt      : string
  reviewedAt      : string | null
  rejectionReason : string | null
  revisionNotes   : string | null
  version         : number
  supersededAt    : string | null
}

export type MerchantDocumentActionStatus =
  | "MISSING"        // required, nothing uploaded
  | "NOT_UPLOADED"   // optional, nothing uploaded
  | "PENDING_REVIEW"
  | "APPROVED"
  | "EXPIRING_SOON"
  | "EXPIRED"
  | "REJECTED"
  | "INVALIDATED"    // was approved, no longer accepted
  | "EXPIRY_MISSING" // there is one, without the expiry date it must have

/** One requirement of a live merchant or outlet, and where its document stands. */
export interface MerchantAccountDocumentStatusRow {
  documentTypeId  : string
  documentTypeName: string
  isRequired      : boolean
  legallyMandatory: boolean
  requiresExpiry  : boolean
  description     : string | null
  instructions    : string | null
  sampleUrl       : string | null
  severity        : ComplianceSeverity
  actionStatus    : MerchantDocumentActionStatus
  /** The document in force. It stays so while its replacement is reviewed. */
  currentDocument : ComplianceDocument | null
  /** The one waiting for review, or sent back. */
  pendingDocument : ComplianceDocument | null
  daysLeft        : number | null
  /** It stops the merchant or the outlet now. */
  blocking        : boolean
  /** When it will. */
  deadline        : string | null
  waived          : boolean
  /**
   * The next stricter demand, decided and not in force yet. A document that is
   * only asked for from then on has a row of its own, optional until that day,
   * and can be sent ahead.
   */
  upcomingChange  : UpcomingRequirementChange | null
}
export interface UpcomingRequirementChange {
  effectiveFrom    : string
  legallyMandatory : boolean
  requiresExpiry   : boolean
  enforcementAction: EnforcementAction
  /** The document approved now meets it. */
  met              : boolean
  /** When it stops trading, unless the document is in order. */
  deadline         : string | null
}
export type OutletDocumentStatusRow = MerchantAccountDocumentStatusRow

/** `fileSize` in bytes: the address takes a file of exactly that length. */
export interface PresignDocumentRequest  { documentTypeId: string; fileType: string; fileSize: number }
export interface PresignDocumentResponse { uploadUrl: string; uploadId: string }

export interface UpsertAccountDocumentRequest {
  documentTypeId : string
  uploadId       : string
  documentName?  : string
  documentNumber?: string
  issueDate?     : string
  expiryDate?    : string
}
export type UpsertOutletDocumentRequest = UpsertAccountDocumentRequest
export type UpsertDocumentRequest       = UpsertAccountDocumentRequest

//* ─── The ERP's view of them ─────────────────────────────────────────────────

/** A document as an admin sees it: with the record that its file has not changed. */
export interface AdminComplianceDocument extends ComplianceDocument {
  contentSha256: string | null
  /** When we took the file and fixed it. */
  sealedAt     : string | null
  /** Set instead for a file that predates sealing: hashed since then only. */
  hashedAt     : string | null
  invalidatedAt: string | null
}

export type ComplianceIssueKind = "MISSING" | "EXPIRED" | "EXPIRING_SOON" | "INVALIDATED"

export interface AdminDocumentRow extends Omit<MerchantAccountDocumentStatusRow, "currentDocument" | "pendingDocument"> {
  issue            : ComplianceIssueKind | null
  standing         : string
  enforcementAction: EnforcementAction
  gracePeriodDays  : number
  inGracePeriod    : boolean
  protectedByReview: boolean
  waiverId         : string | null
  currentDocument  : AdminComplianceDocument | null
  pendingDocument  : AdminComplianceDocument | null
  rules            : { id: string; ruleId: string; version: number }[]
}

/** GET merchants/accounts/:id/documents and merchants/outlets/:id/documents. */
export interface AdminComplianceState {
  merchantId     : string
  merchantName   : string
  outletId       : string | null
  outletName     : string | null
  status         : string
  clearanceStatus: "PENDING_DOCUMENTS" | "CLEARED" | null
  requirements   : AdminDocumentRow[]
  inspection     : { policy: OutletInspectionPolicy; valid: boolean; status: OutletInspectionStatus | null; validUntil: string | null } | null
  nextChangeAt   : string | null
  capabilities   : { canView: boolean; canReview: boolean }
}

export interface DocumentDecision {
  id             : string
  documentId     : string
  documentVersion: number
  contentSha256  : string | null
  decision       : "VERIFIED" | "SENT_BACK" | "INVALIDATED"
  previousStatus : string
  reasonCode     : string | null
  message        : string | null
  internalNote   : string | null
  decidedByName  : string | null
  decidedAt      : string
}

export interface DocumentHistory { versions: AdminComplianceDocument[]; decisions: DocumentDecision[] }

export interface DocumentQueueItem {
  subject     : ComplianceDocumentScope
  id          : string
  documentType: RequirementRef
  merchant    : { id: string; legalBusinessName: string }
  country     : RequirementRef
  outlet      : RequirementRef | null
  documentName: string | null
  status      : DocumentStatus
  expiryDate  : string | null
  uploadedAt  : string
  version     : number
  /** It replaces a document in force. */
  isRenewal   : boolean
}

export interface DocumentQueueResult {
  documents : DocumentQueueItem[]
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
  canReview : boolean
}

/** `version` is the version the reviewer looked at. Only approve goes without a reason. */
export interface DocumentDecisionRequest {
  version       : number
  reasonCode?   : string
  revisionNotes?: string
  internalNote? : string
}

/** Why a document is sent back or no longer accepted (documents/erp.go). OTHER needs words. */
export const DOCUMENT_REASONS = {
  ILLEGIBLE        : "The document cannot be read",
  WRONG_DOCUMENT   : "This is not the document asked for",
  EXPIRED          : "The document has expired",
  NAME_MISMATCH    : "The name does not match the business",
  INCOMPLETE       : "Pages or details are missing",
  SUSPECTED_FORGERY: "The document could not be authenticated",
  REVOKED_BY_ISSUER: "The issuer has revoked the document",
  OTHER            : "Other",
} as const

//* ─── Cases and waivers ──────────────────────────────────────────────────────

export type ComplianceIssueStatus = ComplianceIssueKind | "WAIVED"
export type ComplianceCaseStatus  = "OPEN" | "CLAIMED" | "ESCALATED" | "RESOLVED" | "WAIVED"

export interface ComplianceCaseInfo {
  id                   : string
  status               : ComplianceCaseStatus
  createdAt            : string
  assignedReviewerId   : string | null
  assignedReviewerName : string | null
  assignedAt           : string | null
  escalatedByAdminId   : string | null
  escalatedByAdminName : string | null
  escalatedAt          : string | null
  escalationReason     : string | null
  claimedFromEscalation: boolean
  notifiedCount        : number
  lastNotifiedAt       : string | null
}

export interface ComplianceIssueItem {
  /** The case's id: what every action names. */
  id                : string
  issueStatus       : ComplianceIssueStatus
  caseKind          : ComplianceIssueKind
  severity          : ComplianceSeverity
  inGracePeriod     : boolean
  protectedByReview : boolean
  blocking          : boolean
  deadline          : string | null
  replacementPending: boolean
  documentId        : string | null
  enforcementAction : EnforcementAction
  legallyMandatory  : boolean
  expiryDate        : string | null
  documentType      : RequirementRef
  merchant          : { id: string; legalBusinessName: string; countryId: string; status: string }
  /** null: it is the merchant's own requirement. */
  outlet            : RequirementRef | null
  waiver?           : { id: string; reason: string; expiresAt: string | null; grantedByAdminId: string; grantedByAdminName: string | null }
  case              : ComplianceCaseInfo | null
  capabilities      : {
    canClaim: boolean; canEscalate: boolean; canReassign: boolean
    canNotify: boolean; canWaive: boolean; canRevokeWaiver: boolean
  }
}

interface ComplianceTotals {
  total                : number
  page                 : number
  pageSize             : number
  totalPages           : number
  missingCount         : number
  expiredCount         : number
  expiringCount        : number
  invalidatedCount     : number
  waivedCount          : number
  affectedMerchantCount: number
}

export interface ComplianceOverviewResult extends ComplianceTotals { issues: ComplianceIssueItem[] }

export interface ComplianceMerchantGroup {
  merchant     : { id: string; legalBusinessName: string; countryId: string; countryName: string; status: string }
  issueCount   : number
  worstSeverity: ComplianceSeverity
  hasEscalated : boolean
  hasUnclaimed : boolean
}

export interface ComplianceGroupsResult extends ComplianceTotals { groups: ComplianceMerchantGroup[] }

export interface MerchantComplianceDetail {
  merchant: { id: string; legalBusinessName: string; countryId: string; status: string }
  issues  : ComplianceIssueItem[]
  resolved: {
    id: string; caseKind: ComplianceIssueKind; documentType: RequirementRef; outlet: RequirementRef | null
    createdAt: string; resolvedAt: string | null; resolutionNote: string | null
  }[]
  waivers: {
    id: string; outlet: RequirementRef | null; documentType: RequirementRef; reason: string; expiresAt: string
    grantedByName: string | null; createdAt: string; revokedAt: string | null; revokedByName: string | null; revokedReason: string | null
  }[]
}

export interface ClaimAllComplianceResult {
  claimed    : string[]
  alreadyMine: string[]
  skipped    : { documentTypeId: string; documentTypeName: string; reason: string }[]
}

//* ─── Premises inspections ───────────────────────────────────────────────────

export type OutletInspectionPolicy = "NONE" | "MEAL_PLAN_ONLY" | "ALL"
export type OutletInspectionStatus = "SCHEDULED" | "IN_PROGRESS" | "PASSED" | "FAILED" | "WAIVED" | "CANCELLED"

/** What the merchant sees: never who inspected, their notes, or why one was waived. */
export interface MerchantInspection {
  id              : string
  status          : OutletInspectionStatus
  scheduledFor    : string | null
  startedAt       : string | null
  completedAt     : string | null
  validUntil      : string | null
  findings        : string | null
  failureReasons  : string[]
  remediationDueAt: string | null
  createdAt       : string
}

export interface MerchantInspections {
  required   : boolean
  policy     : OutletInspectionPolicy
  valid      : boolean
  inspections: MerchantInspection[]
}

export interface AdminOutletInspectionRow extends MerchantInspection {
  outletId            : string
  inspectorAdminId    : string | null
  inspectorName       : string | null
  scheduledByName     : string | null
  decidedByName       : string | null
  waiveReason         : string | null
  notes               : string | null
  previousInspectionId: string | null
  photoCount          : number
  outlet              : { id: string; name: string; merchantId: string; addressLine1: string }
  merchant            : { id: string; legalBusinessName: string; countryId: string }
  city                : { name: string } | null
  capabilities        : { canStart: boolean; canReassign: boolean; /** Otherwise only its date. */ canChangeInspector: boolean; canRecord: boolean; canCancel: boolean; /** It is another inspector's: taking or cancelling it needs a reason. */ othersVisit: boolean }
}

export interface OutletInspectionListResult {
  inspections: AdminOutletInspectionRow[]
  counts     : { scheduled: number; inProgress: number; failed: number }
  total      : number
  page       : number
  pageSize   : number
  totalPages : number
}

/** A photo is opened one at a time, by its id: each opening is recorded. */
export interface InspectionPhoto {
  id           : string
  mimeType     : string | null
  fileSize     : number | null
  contentSha256: string | null
  sealed       : boolean
  uploadedAt   : string
}

export interface OutletInspectionDetail extends AdminOutletInspectionRow {
  photos   : InspectionPhoto[]
  checklist: unknown
}
