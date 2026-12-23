import { prisma, MerchantStatus, PayoutVerificationStatus } from "@repo/db"
import { ApiError } from "@/errors/ApiError"
import { auditService } from "@/services/audit"
import { sendEmail } from "@/lib/email/mailer"
import type { AdminScopeContext } from "@repo/types/backend"
import { AdminPermissions, type AdminPermissionKey } from "@repo/types/enums"
import { getDuplicatePayoutFlags } from "./admin.merchant.payout.service"
import { presentPayoutAccount } from "@/modules/merchant"

//* The account directory, applications, documents, compliance and the account
//* lifecycle are the Go backend's (merchant PLAN Parts 1-3), routed to it by
//* the gateway. What stays here is Finance's, until its module moves.

export function buildMerchantScopeFilter(scope: AdminScopeContext, requestedCountryId?: string) {
  if (scope.isGlobal) {
    return requestedCountryId ? { countryId: requestedCountryId } : {}
  }
  const allowedCountries = requestedCountryId && scope.countryIds.includes(requestedCountryId)
    ? [requestedCountryId]
    : scope.countryIds
  return { countryId: { in: allowedCountries } }
}

const notFound = () => new ApiError(404, "Merchant account not found", "NOT_FOUND")

/*
 * One account's Finance slice: its payout accounts, identifiers masked, and
 * whether an active merchant still has none that is verified. The ERP loads it
 * beside the account (Go) and its compliance (Go), each on its own. Out of
 * scope is 404.
 */
export async function getMerchantAccountOperations(merchantId: string, actorScope: AdminScopeContext, actorPermissions: AdminPermissionKey[] = []) {
  const account = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: {
      countryId: true, status: true, deletedAt: true,
      payoutAccounts: {
        where  : { deletedAt: null },
        include: {
          countryPaymentMethod: {
            include: { paymentMethod: { select: { name: true, type: true, code: true } } },
          },
        },
      },
    },
  })

  if (!account || account.deletedAt || (!actorScope.isGlobal && !actorScope.countryIds.includes(account.countryId))) {
    throw notFound()
  }

  // Duplicate bank/mobile-money account detection, only for an admin who holds
  // payout-management access (not a side channel to anyone who can view).
  const canManagePayouts = actorPermissions.includes(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE)
  const duplicateFlags = canManagePayouts
    ? await getDuplicatePayoutFlags(merchantId, account.countryId)
    : new Map<string, number>()
  // Payout account identifiers are encrypted at rest; presentPayoutAccount()
  // strips the ciphertext and attaches `masked`.
  const payoutAccounts = account.payoutAccounts.map((p) => ({
    ...presentPayoutAccount(p, { includeRiskSignals: canManagePayouts }),
    duplicateElsewhere: duplicateFlags.get(p.id) ?? 0,
  }))

  return {
    payoutAccounts,
    hasMissingPayoutAccount: account.status === MerchantStatus.ACTIVE &&
      !account.payoutAccounts.some((p) => p.verificationStatus === PayoutVerificationStatus.VERIFIED),
  }
}

/** Reminds a merchant that it has no verified payout account. */
export async function notifyMerchantAboutMissingPayoutAccount(
  merchantId: string,
  actorId   : string,
  actorScope: AdminScopeContext,
): Promise<{ sent: boolean }> {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { id: true, countryId: true, legalBusinessName: true, businessEmail: true, deletedAt: true },
  })
  if (!merchant || merchant.deletedAt || (!actorScope.isGlobal && !actorScope.countryIds.includes(merchant.countryId))) {
    throw notFound()
  }

  const subject = `Action needed: add a payout account for ${merchant.legalBusinessName}`
  const text = "Your merchant account is active, but you don't have a verified payout account on file yet — you can't receive payouts until you add one. Add a bank, mobile money, or wallet account from your dashboard's payout settings."

  const [{ sent }] = await Promise.all([
    sendEmail({ to: merchant.businessEmail, subject, html: `<p>${text}</p>`, text }),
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
