import { Request, Response, NextFunction } from "express"
import { prisma, MerchantApplicationStatus } from "@repo/db"
import type {
  AuthenticatedMerchantRequest,
  MerchantRequest,
  MerchantLifecycleState,
  MerchantSessionApplication,
  MerchantSessionAccount,
  MerchantMemberContext,
} from "@repo/types/backend"
import type {
  MerchantApplicationStatus as DomainApplicationStatus,
  MerchantStatus as DomainAccountStatus,
} from "@repo/types/enums"

import { ApiError } from "@/errors/ApiError"
import { permissionsOf, type MerchantRole } from "../access/permissions"
import { HttpStatus } from "@/constants/httpStatus"
import { logger } from "@/lib/pino/logger"

const authLog = logger.child({ module: "auth:merchant" })

// MerchantSessionApplication/MerchantSessionAccount/MerchantSessionData are the
// wire contract shared with frontend apps via @repo/types — dates are
// ISO strings there, never Date objects. Prisma returns Date, so every
// date field crossing into req.merchant must be serialized here.
const toIso = (date: Date | null): string | null => (date ? date.toISOString() : null)

const ACCOUNT_SELECT = {
  id               : true,
  status           : true,
  countryId        : true,
  merchantTypeId   : true,
  legalBusinessName: true,
  suspensionReason : true,
  suspendedAt      : true,
  suspensionUntil  : true,
} as const

function deriveState(
  application: { status: DomainApplicationStatus } | null,
  account    : { status: DomainAccountStatus } | null,
): MerchantLifecycleState {
  if (account) {
    if (account.status === "BANNED") return "BANNED"
    if (account.status === "SUSPENDED") return "SUSPENDED"
    return "ACTIVE"
  }

  if (!application) return "NOT_STARTED"

  switch (application.status) {
    case "DRAFT"          : return "DRAFT"
    case "SUBMITTED"      :
    case "UNDER_REVIEW"   : return "PENDING_REVIEW"
    case "NEEDS_REVISION" : return "NEEDS_REVISION"
    case "REJECTED"       : return "REJECTED"
    default:
      // APPROVED with no account row — shouldn't happen, approveApplication
      // creates both atomically. Logged by the caller below.
      return "PENDING_REVIEW"
  }
}

/*
 * STEP 2 of the merchant authorization chain.
 *
 * Order of checks, each short-circuiting the ones below it:
 *   1. isDeleted / isActive — identity-level gates
 *   2. isBanned — checked BEFORE touching account/application at all.
 *      Ban is an identity-level fact, independent of what stage the
 *      merchant was at when it happened (mid-application or post-approval).
 *   3. Only past all of that: the staged account→application query.
 *
 * Staging, not one flattened query:
 *   Stage 1 — MerchantUser + merchantAccount ONLY. For an approved,
 *     operating merchant (the traffic majority once mature), this is
 *     the ONLY query this middleware ever runs.
 *   Stage 2 — MerchantApplication, only reached when Stage 1 found no
 *     account, i.e. the merchant is still somewhere in onboarding.
 *
 * Does NOT load dashboard data (outlet counts, payout verification)
 * — that's business-endpoint-specific, not universal request context.
 */
export async function loadMerchantContext(req: Request, _res: Response, next: NextFunction) {
  const { merchantClerkUserId } = req as AuthenticatedMerchantRequest

  if (!merchantClerkUserId) {
    return next(new ApiError(HttpStatus.UNAUTHORIZED, "Unauthorized", "MISSING_CLERK_ID"))
  }

  // Stage 1
  const merchantUser = await prisma.merchantUser.findUnique({
    where : { externalAuthId: merchantClerkUserId },
    select: {
      id       : true,
      email    : true,
      isActive : true,
      isDeleted: true,
      isBanned : true,
      banReason: true,
      bannedAt : true,
      /*
       * The merchant a login acts for is its ACTIVE membership (merchant PLAN
       * 1.3; the Go backend's TenantResolver), never MerchantAccount.userId: a
       * removed applicant must lose access. At most one row (partial unique
       * MerchantMember_merchantUserId_active_key).
       */
      memberships: {
        where : { status: "ACTIVE", merchant: { deletedAt: null } },
        take  : 1,
        select: {
          id         : true,
          role       : true,
          outletScope: true,
          outlets    : { select: { outletId: true } },
          merchant   : { select: ACCOUNT_SELECT },
        },
      },
      merchantAccount: {
        where : { deletedAt: null },
        select: { ...ACCOUNT_SELECT, members: { where: { merchantUserId: { not: null } }, select: { merchantUserId: true } } },
      },
    },
  })

  if (!merchantUser) {
    return next(new ApiError(HttpStatus.UNAUTHORIZED, "Unauthorized", "MERCHANT_USER_NOT_FOUND"))
  }

  if (merchantUser.isDeleted) {
    authLog.warn({ merchantUserId: merchantUser.id }, "Blocked request — merchant user deleted")
    return next(new ApiError(HttpStatus.FORBIDDEN, "This account no longer exists.", "MERCHANT_DELETED"))
  }

  if (!merchantUser.isActive) {
    authLog.warn({ merchantUserId: merchantUser.id }, "Blocked request — merchant user inactive")
    return next(new ApiError(HttpStatus.FORBIDDEN, "This account has been deactivated.", "MERCHANT_INACTIVE"))
  }

  //* Prisma's generated enums and @repo/types' hand-declared enums
  //* are nominally distinct types even with identical string values
  //* — TS enums aren't structurally compatible across separate
  //* declarations. Cast at this exact boundary (Prisma layer →
  //* domain-contract layer), not scattered elsewhere.
  const domainUser = {
    id       : merchantUser.id,
    email    : merchantUser.email,
    isActive : merchantUser.isActive,
    isBanned : merchantUser.isBanned,
    banReason: merchantUser.banReason,
    bannedAt : toIso(merchantUser.bannedAt),
  }

  if (merchantUser.isBanned) {
    authLog.warn({ merchantUserId: merchantUser.id }, "Blocked request — merchant banned")

    ;(req as Partial<MerchantRequest>).merchant = {
      user       : domainUser,
      application: null,
      account    : null,
      member     : null,
      state      : "BANNED",
    }

    return next()
  }

  /*
   * The membership decides the merchant. Interim (until the Go backend has
   * reconciled it, which its session does on first load): an applicant whose
   * approved account has no membership row for them at all is its admin, as
   * Go's reconciliation will record. A REMOVED row is a row: no fallback.
   */
  const membership = merchantUser.memberships[0] ?? null
  const own = merchantUser.merchantAccount
  const unreconciled = !membership && own && !own.members.some((m) => m.merchantUserId === merchantUser.id)
    ? own
    : null
  const rawAccount = membership?.merchant ?? (unreconciled ? { ...unreconciled, members: undefined } : null)

  const account: MerchantSessionAccount | null = rawAccount
    ? {
        id               : rawAccount.id,
        countryId        : rawAccount.countryId,
        merchantTypeId   : rawAccount.merchantTypeId,
        legalBusinessName: rawAccount.legalBusinessName,
        suspensionReason : rawAccount.suspensionReason,
        status           : rawAccount.status as unknown as DomainAccountStatus,
        suspendedAt      : toIso(rawAccount.suspendedAt),
        suspensionUntil  : toIso(rawAccount.suspensionUntil),
      }
    : null

  const role: MerchantRole | null = membership ? (membership.role as MerchantRole) : unreconciled ? "MERCHANT_ADMIN" : null
  const member: MerchantMemberContext | null = role
    ? {
        id         : membership?.id ?? null,
        role,
        permissions: permissionsOf(role),
        outletScope: membership ? (membership.outletScope as "ALL" | "RESTRICTED") : "ALL",
        outletIds  : membership?.outletScope === "RESTRICTED" ? membership.outlets.map((o) => o.outletId) : [],
      }
    : null

  // Stage 2 — only when the login acts for no merchant
  let application: MerchantSessionApplication | null = null

  if (!account) {
    // Queried directly against MerchantApplication by userId — not via
    // a MerchantUser relation traversal — so this doesn't depend on
    // the `applications` → `application` relation rename.
    const rawApplication = await prisma.merchantApplication.findUnique({
      where : { userId: merchantUser.id },
      select: {
        id             : true,
        status         : true,
        countryId      : true,
        merchantTypeId   : true,
        submittedAt    : true,
        reviewedAt     : true,
        approvedAt     : true,
        rejectionReason: true,
        revisionNotes  : true,
        reasonCode     : true,
      },
    })

    if (rawApplication) {
      application = {
        ...rawApplication,
        status     : rawApplication.status as unknown as DomainApplicationStatus,
        submittedAt: toIso(rawApplication.submittedAt),
        reviewedAt : toIso(rawApplication.reviewedAt),
        approvedAt : toIso(rawApplication.approvedAt),
      }

      if (rawApplication.status === MerchantApplicationStatus.APPROVED) {
        authLog.error(
          { merchantUserId: merchantUser.id, applicationId: rawApplication.id },
          "Application is APPROVED but no MerchantAccount exists — data inconsistency",
        )
      }
    }
  }

  ;(req as Partial<MerchantRequest>).merchant = {
    user: domainUser,
    application,
    account,
    member,
    state: deriveState(application, account),
  }

  next()
}