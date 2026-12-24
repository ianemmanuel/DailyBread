/*
 * Pure — the encryption/masking boundary for MerchantPayoutAccount responses.
 * Split out of merchant.payout.service.ts (Merchant 1D) so it's unit-testable
 * without a database, same rationale as merchant.payoutRisk.ts and
 * merchant.outletClearance.ts before it.
 *
 * This file is the ONLY exit to any client: presentPayoutAccount() for the
 * merchant, presentPayoutAccountForAdmin() and presentPayoutDecision() for the
 * ERP. Each lists the fields it returns, so a column added to the table reaches
 * nobody until it is named here. Nothing here talks to Prisma or a provider.
 */

// The banking identifiers stored as ciphertext. paypalEmail / stripeAccountId
// are contact identifiers, not bank credentials — left in the clear.
export type SensitiveField = "bankCode" | "branchCode" | "accountNumber" | "swiftCode" | "iban" | "routingNumber" | "mobileNumber"
export const SENSITIVE_FIELDS: SensitiveField[] = ["bankCode", "branchCode", "accountNumber", "swiftCode", "iban", "routingNumber", "mobileNumber"]

export interface PayoutMaskedDetails {
  bankCode?     : string
  branchCode?   : string
  accountNumber?: string
  swiftCode?    : string
  iban?         : string
  routingNumber?: string
  mobileNumber? : string
}

type Row = Record<string, unknown>

const pick = (row: Row, fields: readonly string[]): Row =>
  Object.fromEntries(fields.filter((f) => f in row).map((f) => [f, row[f]]))

/** The "••••1234" forms, or null when none were captured. */
export function maskedDetails(account: object): PayoutMaskedDetails | null {
  const mask = (account as Row).maskedDetails
  return mask && typeof mask === "object" ? (pick(mask as Row, SENSITIVE_FIELDS) as PayoutMaskedDetails) : null
}

/** The method's public name. The rest of CountryPaymentMethod (provider wiring,
 *  our own account details) is Finance's configuration. */
function method(row: Row): Row {
  const m = (row.countryPaymentMethod as { paymentMethod?: Row } | undefined)?.paymentMethod
  return m ? { countryPaymentMethod: { paymentMethod: pick(m, ["name", "type", "logoUrl", "code", "description"]) } } : {}
}

const MERCHANT_FIELDS = [
  "id", "merchantId", "countryPaymentMethodId", "isDefault", "isActive",
  "accountHolderName", "bankName", "branchName", "mobileNetwork", "paypalEmail", "stripeAccountId",
  "verificationStatus", "failureReason", "verifiedAt", "createdAt", "updatedAt",
] as const

/** What a merchant is told about its own account. failureReason is the sentence
 *  written for it. The code behind it stays here: DUPLICATE_ACCOUNT would confirm
 *  that another merchant uses the number, and ADD_VELOCITY names a risk rule. */
export function presentPayoutAccount(account: object): Row {
  const row = account as Row
  return { ...pick(row, MERCHANT_FIELDS), masked: maskedDetails(row), ...method(row) }
}

const ERP_FIELDS = [
  "id", "isDefault", "isActive", "accountHolderName", "bankName", "branchName", "mobileNetwork", "paypalEmail", "stripeAccountId",
  "verificationStatus", "verificationMethod", "failureReason", "verifiedAt", "createdAt",
] as const

/** An account on the ERP's merchant page (merchants:accounts:read). The risk
 *  signals are for who decides on accounts (merchants:payout_accounts:manage). */
export function presentPayoutAccountForAdmin(account: object, opts: { includeRiskSignals: boolean }): Row {
  const row = account as Row
  return {
    ...pick(row, ERP_FIELDS),
    ...(opts.includeRiskSignals ? pick(row, ["riskFlags", "nameMatchScore"]) : {}),
    masked: maskedDetails(row),
    ...method(row),
  }
}

const DECISION_FIELDS = [
  "id", "merchantId", "verificationStatus", "verificationFailureCode", "failureReason", "verifiedAt", "reviewedAt",
  "isActive", "isDefault", "deactivatedAt", "deactivationReason",
] as const

/** Where an account stands after an admin's decision, for that admin. */
export function presentPayoutDecision(account: object): Row {
  return { ...pick(account as Row, DECISION_FIELDS), masked: maskedDetails(account) }
}
