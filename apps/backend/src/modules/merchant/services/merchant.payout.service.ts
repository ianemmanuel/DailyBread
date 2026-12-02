import { prisma, Prisma, PayoutVerificationStatus, PaymentDirection } from "@repo/db"
import { ApiError } from "@/middleware/error"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"
import { SYSTEM_USER_ID } from "@/constants/system"
import { AddPayoutAccountRequest } from "@repo/types/backend"
import {
  encryptOptional,
  decryptOptional,
  blindIndexOptional,
  maskTail,
} from "@/lib/crypto/field-encryption"
import { getPayoutVerificationProvider, formatChecksProvider, bestNameMatch } from "@/lib/payout-verification"
import {
  getPayoutVerificationRequirement,
  resolveProofForCreate,
  createProofDocument,
  presignPayoutProofUpload,
} from "./merchant.payoutProof"
import { isOutboundMethodPayable, resolveProviderGateway } from "@/modules/finance"
import { resolveSupportedBanks, type BankListGateway } from "./merchant.payoutBanks"
import type { MerchantSupportedBanks } from "@repo/types/backend"
import { computePayoutRiskFlags, decidePayoutAccountStatus, resolvePayoutFailureCode, type PayoutRiskFlag } from "./merchant.payoutRisk"
import { notifyAdminsPayoutAccountNeedsReview } from "@/lib/payout-verification/admin-review-notify"
import { presentPayoutAccount, SENSITIVE_FIELDS, type PayoutMaskedDetails } from "./merchant.payoutPresentation"
import {
  PAYOUT_ADD_VELOCITY_MAX,
  PAYOUT_ADD_VELOCITY_WINDOW_DAYS,
  PAYOUT_NAME_MATCH_MIN,
} from "@/constants/merchant"

const serviceLog = logger.child({ module: "merchant-payout-service" })

/*
 * CLAUDE.md #7 — payout hardening, no external API. Merchant 1D on top of it —
 * automatic provider-backed verification for BANK accounts (see
 * lib/payout-verification/finance-bank.provider.ts and its own doc comment
 * for the Finance ownership boundary).
 *
 *   • The six sensitive banking identifiers (bankCode, accountNumber,
 *     swiftCode, iban, routingNumber, mobileNumber) are AES-256-GCM
 *     encrypted at rest. presentPayoutAccount() is the only exit to a client
 *     and it returns `masked` ("••••1234") only — never the plaintext,
 *     even to the owning merchant (matches Stripe / every serious platform).
 *   • accountNumberHash / mobileNumberHash are keyed HMAC blind indexes so
 *     admin duplicate-detection can match across merchants without decrypting.
 *   • getPayoutVerificationProvider() automatically calls Finance's
 *     BankAccountResolutionCapability for a BANK account when the merchant's
 *     country has one configured; structural checksums (IBAN mod-97, ABA,
 *     MSISDN) still run first and still gate a malformed identifier with a
 *     400 before the row exists — unchanged from before Merchant 1D.
 *   • A weak account-holder-name match, add-velocity, or a shared identifier
 *     with another merchant sets riskFlags and routes the account to
 *     REQUIRES_REVIEW instead of straight to VERIFIED — the risk decision
 *     itself is the pure, tested merchant.payoutRisk.ts core.
 */

// presentPayoutAccount / PayoutMaskedDetails / SENSITIVE_FIELDS now live in
// merchant.payoutPresentation.ts (pure, unit-tested) — re-exported here so
// admin.merchant.service.ts's existing import keeps working unchanged.
export { presentPayoutAccount, type PayoutMaskedDetails }

// Validates that the CountryPaymentMethod exists, is ACTIVE, is OUTBOUND,
// and belongs to the merchant's registered country.
async function assertValidPayoutMethod(
  countryPaymentMethodId: string,
  merchantCountryId       : string,
) {
  const method = await prisma.countryPaymentMethod.findUnique({
    where  : { id: countryPaymentMethodId },
    include: { paymentMethod: { select: { name: true, type: true } } },
  })

  if (!method) throw new ApiError(404, "Payment method not found", "NOT_FOUND")
  if (method.countryId !== merchantCountryId) throw new ApiError(400, "This payment method is not available in your country", "COUNTRY_MISMATCH")
  if (method.direction !== PaymentDirection.OUTBOUND) throw new ApiError(400, "This payment method cannot be used for payouts", "WRONG_DIRECTION")
  if (method.status !== "ACTIVE") throw new ApiError(400, "This payment method is currently unavailable", "METHOD_INACTIVE")

  return method
}

//* Add payout account

export async function addPayoutAccount(
  merchantId: string,
  input   : AddPayoutAccountRequest,
) {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: {
      id: true, countryId: true, status: true, legalBusinessName: true, ownerFirstName: true, ownerLastName: true,
      country: { select: { name: true } },
    },
  })
  if (!merchant) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  if (merchant.status !== "ACTIVE") throw new ApiError(403, "Your account has been deactivated", "ACCOUNT_INACTIVE")

  const method = await assertValidPayoutMethod(input.countryPaymentMethodId, merchant.countryId)
  const type = method.paymentMethod.type

  // Minimum required fields per method type
  if (type === "MOBILE_MONEY" && !input.mobileNumber) {
    throw new ApiError(400, "mobileNumber is required for mobile money accounts", "MISSING_FIELDS")
  }
  if (type === "BANK" && (!input.accountNumber || !input.bankName)) {
    throw new ApiError(400, "accountNumber and bankName are required for bank accounts", "MISSING_FIELDS")
  }

  // Merchant 1E — the bank a merchant picks must originate from the authoritative
  // supported-bank list (Finance's BANK_LIST capability), not be invented by
  // the client. Only enforced when a list is actually available for this
  // merchant's country/provider; when it isn't (supported: false — capability
  // not configured yet) the manual bankName/bankCode fallback stays allowed.
  // On a match we also canonicalise the display name from the provider list.
  if (type === "BANK") {
    const supported = await listSupportedBanks(merchantId, input.countryPaymentMethodId)
    if (supported.supported && supported.banks.length > 0) {
      const match = input.bankCode
        ? supported.banks.find((b) => b.code === input.bankCode)
        : undefined
      if (!match) {
        throw new ApiError(400, "Select your bank from the supported list", "BANK_NOT_IN_SUPPORTED_LIST")
      }
      input.bankName = match.name
    }
  }
  if (type === "DIGITAL_WALLET" && !input.paypalEmail && !input.stripeAccountId) {
    throw new ApiError(400, "A wallet identifier is required", "MISSING_FIELDS")
  }

  // How this country verifies bank accounts, and — in MANUAL mode — the
  // proof document that must accompany the submission. Validated BEFORE any
  // row is written, so an account is never stored without the proof its
  // country requires. PROVIDER and MANUAL are mutually exclusive here: a
  // document sent to a PROVIDER-mode country is a 400, not a silent ignore.
  const verificationRequirement = await getPayoutVerificationRequirement(merchant.countryId)
  const proof = await resolveProofForCreate(merchantId, merchant.countryId, type, input.proofDocument)

  // BANK is the only method type with a provider verification capability
  // today (BANK_ACCOUNT_RESOLUTION) — its request is currency-discriminated,
  // so resolve the merchant's country currency once, up front. Absent (country
  // has no CountryFinancialConfig yet) => the verification provider falls
  // back to the pre-Merchant-1D offline path automatically, nothing throws.
  const currency = type === "BANK"
    ? (await prisma.countryFinancialConfig.findUnique({
        where : { countryId: merchant.countryId },
        select: { currencyCode: true },
      }))?.currencyCode ?? null
    : null

  // Verification. In PROVIDER-mode countries this calls Finance's provider
  // gateway (getPayoutVerificationProvider() -> finance-bank.provider.ts).
  // In MANUAL-mode countries no provider is contacted at all — the country
  // has none that can resolve a bank account — so only the offline
  // structural checks run and the account lands PENDING for an admin to
  // review against the uploaded proof. Every other method type takes the
  // offline path as it always did. A malformed identifier (bad IBAN
  // checksum, an implausible phone number) never reaches the database on any
  // path, because formatChecksProvider runs first in all of them.
  const verifier = verificationRequirement.mode === "MANUAL"
    ? formatChecksProvider
    : getPayoutVerificationProvider()
  const outcome = await verifier.verify({
    methodType       : type,
    accountHolderName: input.accountHolderName,
    bankName         : input.bankName,
    bankCode         : input.bankCode,
    accountNumber    : input.accountNumber,
    swiftCode        : input.swiftCode,
    iban             : input.iban,
    routingNumber    : input.routingNumber,
    mobileNetwork    : input.mobileNetwork,
    mobileNumber     : input.mobileNumber,
    paypalEmail      : input.paypalEmail,
    stripeAccountId  : input.stripeAccountId,
    countryId        : merchant.countryId,
    currency,
  })
  if (outcome.fieldErrors && outcome.fieldErrors.length > 0) {
    throw new ApiError(400, outcome.fieldErrors.join("; "), "INVALID_ACCOUNT_DETAILS")
  }

  // --- Risk signals (advisory; they route to review, they don't block) ---
  // Name match: when the provider itself resolved an account-holder name,
  // that's the authoritative thing to compare against the merchant's legal
  // identity (spec §10) — it's what the bank actually says, not what the
  // merchant typed. Falls back to the merchant-typed name when no provider name
  // is available (every non-verified path), unchanged from before Merchant 1D.
  const verifiedAccountName = typeof outcome.meta?.verifiedAccountName === "string" ? outcome.meta.verifiedAccountName : null
  const nameMatchScore = bestNameMatch(verifiedAccountName || input.accountHolderName, [
    merchant.legalBusinessName,
    `${merchant.ownerFirstName} ${merchant.ownerLastName}`,
  ])

  const velocityWindowStart = new Date(Date.now() - PAYOUT_ADD_VELOCITY_WINDOW_DAYS * 86_400_000)
  const recentAdds = await prisma.merchantPayoutAccount.count({
    where: { merchantId, createdAt: { gte: velocityWindowStart } }, // includes since-removed rows on purpose
  })

  const accountNumberHash = blindIndexOptional(input.accountNumber)
  const mobileNumberHash  = blindIndexOptional(input.mobileNumber)
  const dupHashes = [accountNumberHash, mobileNumberHash].filter((h): h is string => !!h)
  let isDuplicate = false
  if (dupHashes.length > 0) {
    const dupCount = await prisma.merchantPayoutAccount.count({
      where: {
        merchantId : { not: merchantId },
        deletedAt: null,
        merchant   : { countryId: merchant.countryId },
        OR       : dupHashes.flatMap((h) => [{ accountNumberHash: h }, { mobileNumberHash: h }]),
      },
    })
    isDuplicate = dupCount > 0
  }

  // The one place the risk decision is made — pure, tested (merchant.payoutRisk.ts).
  const riskFlags: PayoutRiskFlag[] = computePayoutRiskFlags({
    nameMatchScore,
    nameMatchMin       : PAYOUT_NAME_MATCH_MIN,
    isDuplicate,
    addVelocityExceeded: recentAdds >= PAYOUT_ADD_VELOCITY_MAX,
  })
  const verificationStatus = decidePayoutAccountStatus(outcome.status, riskFlags) as PayoutVerificationStatus
  const verificationFailureCode = resolvePayoutFailureCode(verificationStatus, outcome.failureCode, riskFlags)
  // Safe, human-readable "why" for the merchant + ERP — never account data.
  // For a provider-VERIFIED account that risk routed to REQUIRES_REVIEW,
  // outcome.reason would read "confirmed by the provider" (misleading), so
  // use review wording there instead.
  const safeReason =
    verificationStatus === "VERIFIED"
      ? null
      : verificationStatus === "REQUIRES_REVIEW" && outcome.status === "VERIFIED"
        ? "Your payout account needs a manual review before it can be used."
        : outcome.reason ?? null

  // --- Encrypt sensitive fields + build the masked display object ---
  const masked: PayoutMaskedDetails = {}
  for (const f of SENSITIVE_FIELDS) {
    const v = input[f]?.trim()
    if (v) masked[f] = maskTail(v)
  }

  // First active account becomes default automatically. The count + create
  // run in one transaction so two concurrent adds can't both read "0
  // existing" and both become default (spec §21 — concurrent requests must
  // never leave the account set in a contradictory state).
  const account = await prisma.$transaction(async (tx) => {
    const existingActive = await tx.merchantPayoutAccount.count({
      where: { merchantId, isActive: true, deletedAt: null },
    })

    const created = await tx.merchantPayoutAccount.create({
      data: {
        merchantId,
        countryPaymentMethodId: input.countryPaymentMethodId,
        // The payout DESTINATION, and only a verified account may be it.
        // setDefaultPayoutAccount already refuses anything unverified;
        // this implicit "first account wins" path used to bypass that and
        // could leave a PENDING account marked as where money goes.
        // An account that verifies later is promoted by verifyPayoutAccount.
        isDefault             : existingActive === 0 && verificationStatus === PayoutVerificationStatus.VERIFIED,
        accountHolderName     : input.accountHolderName,
        mobileNetwork         : input.mobileNetwork ?? null,
        bankName              : input.bankName      ?? null,
        branchName            : input.branchName    ?? null,
        paypalEmail           : input.paypalEmail   ?? null,
        stripeAccountId       : input.stripeAccountId ?? null,
        // encrypted at rest
        bankCode              : encryptOptional(input.bankCode),
        branchCode            : encryptOptional(input.branchCode),
        accountNumber         : encryptOptional(input.accountNumber),
        swiftCode             : encryptOptional(input.swiftCode),
        iban                  : encryptOptional(input.iban),
        routingNumber         : encryptOptional(input.routingNumber),
        mobileNumber          : encryptOptional(input.mobileNumber),
        accountNumberHash,
        mobileNumberHash,
        maskedDetails         : Object.keys(masked).length > 0
          ? (JSON.parse(JSON.stringify(masked)) as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        nameMatchScore,
        riskFlags,
        verificationStatus,
        verificationFailureCode,
        verificationMethod    : outcome.method,
        // Safe "why" for any non-VERIFIED outcome — FAILED, REQUIRES_REVIEW,
        // or a PENDING that's awaiting manual review because the provider
        // can't verify this currency. Never account data (guaranteed safe
        // upstream). Same field the manual admin-reject path already uses.
        failureReason         : safeReason,
        // verifiedAt marks *when* an automatic VERIFIED happened; verifiedBy
        // stays null here — it's "adminUserId if MANUAL" (see schema), and
        // this path isn't manual.
        verifiedAt            : verificationStatus === "VERIFIED" ? new Date() : null,
        // Never the raw identifiers — outcome.meta only ever holds safe,
        // derived fields (see finance-bank.provider.ts). riskFlags/
        // nameMatchScore are already columns; kept here too only for a
        // single-glance audit record alongside the provider outcome.
        verificationMeta      : JSON.parse(JSON.stringify({ outcome, riskFlags, nameMatchScore })) as Prisma.InputJsonValue,
      },
      include: {
        countryPaymentMethod: {
          include: { paymentMethod: { select: { name: true, type: true, logoUrl: true, code: true } } },
        },
      },
    })

    // Same transaction as the account itself — a MANUAL-mode account can
    // never exist without the proof it was accepted on.
    if (proof) await createProofDocument(tx, created.id, proof)
    return created
  })

  serviceLog.info(
    { merchantId, accountId: account.id, methodType: type, verificationStatus, riskFlags, verificationMethod: outcome.method },
    "Payout account added",
  )
  auditService.log({
    adminUserId: SYSTEM_USER_ID, // merchant self-service action — same convention as outlet.flagged
    action     : "merchant_payout_account.added",
    entityType : "MerchantPayoutAccount",
    entityId   : account.id,
    changes    : { after: { verificationStatus, verificationFailureCode, verificationMethod: outcome.method, methodType: type } },
    metadata   : { merchantId, riskFlags },
  })

  if (verificationStatus === "FAILED" || verificationStatus === "REQUIRES_REVIEW") {
    void notifyMerchantAboutVerificationOutcome(merchantId, account.id, verificationStatus)
    // §14/§15 — the ERP-side operational signal, scoped to admins who can act
    // on this country. Best-effort; never blocks account creation.
    const maskedAccount =
      masked.accountNumber ?? masked.iban ?? masked.mobileNumber ?? input.paypalEmail ?? input.stripeAccountId ?? "—"
    void notifyAdminsPayoutAccountNeedsReview({
      accountId    : account.id,
      merchantId,
      merchantName   : merchant.legalBusinessName,
      countryId    : merchant.countryId,
      countryName  : merchant.country?.name ?? "—",
      bankLabel    : input.bankName ?? method.paymentMethod.name,
      maskedAccount,
      status       : verificationStatus,
    })
  }

  return presentPayoutAccount(account)
}

/*
 * Best-effort merchant-facing nudge for the two "needs attention" outcomes —
 * VERIFIED/PENDING are visible immediately in /setup/payout and don't need
 * one. Deliberately generic wording, never a raw risk-flag code (spec §16:
 * the merchant never needs to see "ADD_VELOCITY"). A write failure here must
 * never fail account creation — the account is already committed.
 */
async function notifyMerchantAboutVerificationOutcome(
  merchantId : string,
  accountId: string,
  status   : "FAILED" | "REQUIRES_REVIEW",
): Promise<void> {
  try {
    await prisma.merchantNotification.create({
      data: {
        merchantId,
        type: status === "FAILED" ? "PAYOUT_VERIFICATION_FAILED" : "PAYOUT_REVIEW_REQUIRED",
        title: status === "FAILED" ? "Payout account verification failed" : "Payout account needs review",
        message: status === "FAILED"
          ? "We couldn't verify your payout account. Please check the details and add it again."
          : "We're reviewing your payout account. We'll let you know once it's ready.",
        metadata: { accountId },
      },
    })
  } catch (err) {
    serviceLog.warn({ err, merchantId, accountId }, "Failed to write payout verification notification")
  }
}

//* Remove (deactivate) a payout account.
//
// This is a SOFT delete — the row stays (isActive:false, deletedAt set) so a
// verified/previously-usable payout destination is never physically erased
// (§8: financial history is preserved; a future payout run must still be able
// to resolve which account it paid). What changes here vs. before is WHICH
// accounts a merchant may clear on their own:
//
//   • A non-VERIFIED account (PENDING / FAILED / REQUIRES_REVIEW) never
//     became a real payout destination — the merchant may always remove it,
//     even if it's their only one, so a bad first attempt isn't a dead end
//     (§7 "correct/replace/retry").
//   • A VERIFIED account that is the merchant's only active one can't be
//     removed directly — they must add + get a replacement verified first
//     (replacement semantics, §7), so they're never left with zero usable
//     accounts by a single click.

export async function removePayoutAccount(merchantId: string, accountId: string) {
  const account = await prisma.merchantPayoutAccount.findUnique({ where: { id: accountId } })

  if (!account || account.deletedAt) throw new ApiError(404, "Payout account not found", "NOT_FOUND")
  if (account.merchantId !== merchantId) throw new ApiError(403, "Unauthorized", "FORBIDDEN")

  const isVerified = account.verificationStatus === PayoutVerificationStatus.VERIFIED

  await prisma.$transaction(async (tx) => {
    const otherVerified = await tx.merchantPayoutAccount.findFirst({
      where  : { merchantId, isActive: true, deletedAt: null, id: { not: accountId }, verificationStatus: PayoutVerificationStatus.VERIFIED },
      orderBy: { createdAt: "asc" },
    })

    // Removing a VERIFIED account that's the merchant's LAST verified one would
    // leave them unable to be paid out — force replace-first (§7).
    if (isVerified && !otherVerified) {
      throw new ApiError(
        400,
        "This is your only verified payout account. Add another account and get it verified first, then remove this one.",
        "CANNOT_REMOVE_ONLY_VERIFIED_ACCOUNT",
      )
    }

    // If the account being removed is the default, hand the flag to another
    // VERIFIED account — never to a non-verified one.
    if (account.isDefault && otherVerified) {
      await tx.merchantPayoutAccount.update({ where: { id: otherVerified.id }, data: { isDefault: true } })
    }

    await tx.merchantPayoutAccount.update({
      where: { id: accountId },
      data : { isActive: false, deletedAt: new Date(), isDefault: false },
    })
  })

  serviceLog.info({ merchantId, accountId, wasVerified: isVerified }, "Payout account removed")
  auditService.log({
    adminUserId: SYSTEM_USER_ID,
    action     : "merchant_payout_account.removed",
    entityType : "MerchantPayoutAccount",
    entityId   : accountId,
    changes    : { before: { verificationStatus: account.verificationStatus, isActive: true }, after: { isActive: false } },
    metadata   : { merchantId },
  })
  return { success: true }
}

//* Set default payout account

export async function setDefaultPayoutAccount(merchantId: string, accountId: string) {
    const account = await prisma.merchantPayoutAccount.findUnique({
        where: { id: accountId },
    })

    if (!account || account.deletedAt) throw new ApiError(404, "Payout account not found", "NOT_FOUND")
    if (account.merchantId !== merchantId)  throw new ApiError(403, "Unauthorized", "FORBIDDEN")
    if (!account.isActive) throw new ApiError(400, "This account is not active", "ACCOUNT_INACTIVE")

    if (account.verificationStatus !== PayoutVerificationStatus.VERIFIED) {
        throw new ApiError(
        400,
        "Only verified accounts can be set as default",
        "ACCOUNT_NOT_VERIFIED",
        )
    }

    await prisma.$transaction([
        prisma.merchantPayoutAccount.updateMany({
        where: { merchantId, deletedAt: null },
        data : { isDefault: false },
        }),
        prisma.merchantPayoutAccount.update({
        where: { id: accountId },
        data : { isDefault: true },
        }),
    ])

    serviceLog.info({ merchantId, accountId }, "Default payout account updated")
    auditService.log({
        adminUserId: SYSTEM_USER_ID,
        action     : "merchant_payout_account.default_changed",
        entityType : "MerchantPayoutAccount",
        entityId   : accountId,
        changes    : { after: { isDefault: true } },
        metadata   : { merchantId },
    })
    return { success: true }
}

//* List payout accounts

export async function listPayoutAccounts(merchantId: string) {
  const accounts = await prisma.merchantPayoutAccount.findMany({
    where  : { merchantId, deletedAt: null },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    include: {
      countryPaymentMethod: {
        include: { paymentMethod: { select: { name: true, type: true, logoUrl: true, code: true } } },
      },
    },
  })
  return accounts.map((a) => presentPayoutAccount(a))
}

//* Get single payout account
// Full record minus the encrypted identifiers — the merchant sees the masked
// forms (••••1234) and verification status, never the raw numbers back.

export async function getPayoutAccount(merchantId: string, accountId: string) {
  const account = await prisma.merchantPayoutAccount.findUnique({
    where  : { id: accountId },
    include: {
      countryPaymentMethod: {
        include: {
          paymentMethod: { select: { name: true, type: true, logoUrl: true, code: true, description: true } },
        },
      },
    },
  })

  if (!account || account.deletedAt) throw new ApiError(404, "Payout account not found", "NOT_FOUND")
  if (account.merchantId !== merchantId)  throw new ApiError(403, "Unauthorized", "FORBIDDEN")

  return presentPayoutAccount(account)
}

//* Get available payout methods for merchant's country

export async function getAvailablePayoutMethods(merchantId: string) {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { countryId: true },
  })
  if (!merchant) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")

  const methods = await prisma.countryPaymentMethod.findMany({
    where  : {
      countryId: merchant.countryId,
      direction: PaymentDirection.OUTBOUND,
      status   : "ACTIVE",
    },
    orderBy: { displayOrder: "asc" },
    include: {
      paymentMethod: { select: { name: true, type: true, logoUrl: true, code: true, description: true } },
      countryProviderAccount: {
        select: {
          status: true,
          enabledCapabilities: true,
          paymentProvider: { select: { status: true } },
        },
      },
    },
  })

  // A merchant may only be offered a method that can ACTUALLY execute a payout
  // today: it must be bound (on the Finance page) to a provider account that
  // is ACTIVE, whose provider is ACTIVE, and that enables the payout
  // capability this method type needs (PAYOUT_BANK / PAYOUT_MOBILE_MONEY).
  // The capability rule is Finance's — reused via methodProviderAccountProblem,
  // never re-implemented here. An unwired or unusable method is silently
  // dropped rather than offered and then failing at account creation.
  return methods
    .filter((m) =>
      isOutboundMethodPayable({
        methodType: m.paymentMethod.type,
        account: m.countryProviderAccount
          ? {
              status: m.countryProviderAccount.status,
              enabledCapabilities: m.countryProviderAccount.enabledCapabilities,
              providerStatus: m.countryProviderAccount.paymentProvider.status,
            }
          : null,
      }),
    )
    // Reshape to the merchant-facing contract — the provider account was only
    // needed to decide eligibility; its status/capabilities never leave the
    // backend.
    .map((m) => ({
      id          : m.id,
      countryId   : m.countryId,
      direction   : m.direction,
      status      : m.status,
      displayOrder: m.displayOrder,
      paymentMethod: m.paymentMethod,
    }))
}

//* List supported banks (Merchant 1E)
//
// Merchant UI -> here -> Finance's provider gateway -> the active provider's
// own BANK_LIST capability -> normalized -> here -> Merchant UI. This
// function is the ONLY place the merchant domain touches Finance for this —
// it never knows which provider is configured, its endpoint, or its
// response shape (Flutterwave's /banks lives entirely in
// flutterwave.adapter.ts). The country is always the CALLER'S OWN
// registered country, resolved server-side — nothing here accepts a
// country from the request, so there's no way to request another
// country's bank list.
//
// `code` in each returned bank is the exact value that must come back as
// AddPayoutAccountRequest.bankCode — the same identifier the bank
// resolution verification capability (finance-bank.provider.ts) expects.

const bankListGateway: BankListGateway = {
  async listBanks(countryId, countryCode, countryPaymentMethodId) {
    // BANK_LIST is PAYMENT_METHOD-routed: the directory comes from whoever
    // will EXECUTE the payout, because the bankCode the merchant picks here is
    // the one stored on the account and later handed to that provider to
    // move money. Routing it through the bank-VERIFICATION binding instead
    // would hand the payout provider a code from another vocabulary — and
    // would leave a MANUAL-verification country (no binding at all) with no
    // bank picker whatsoever.
    const { adapter, ctx } = await resolveProviderGateway(countryId, "BANK_LIST", { countryPaymentMethodId })
    // resolveProviderGateway already asserts the adapter implements the
    // capability it validated before returning — bankList is guaranteed
    // present here (same guarantee finance-bank.provider.ts relies on for
    // bankResolution).
    return adapter.bankList!.listBanks(ctx, { countryCode })
  },
}

export async function listSupportedBanks(
  merchantId              : string,
  countryPaymentMethodId: string,
): Promise<MerchantSupportedBanks> {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { countryId: true, country: { select: { code: true } } },
  })
  if (!merchant) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")

  // Validates the method is this country's, ACTIVE and OUTBOUND before it is
  // used as routing context — a method id from elsewhere cannot widen access.
  await assertValidPayoutMethod(countryPaymentMethodId, merchant.countryId)

  return resolveSupportedBanks(bankListGateway, merchant.countryId, merchant.country.code, countryPaymentMethodId)
}

/**
 * Internal-only: decrypt a payout account's sensitive identifiers for use by
 * a payout provider when money movement is built. NOT reachable from any
 * route today — exists so the encryption boundary is a single, obvious
 * choke point when that work starts.
 */
export async function decryptPayoutIdentifiers(accountId: string) {
  const a = await prisma.merchantPayoutAccount.findUnique({ where: { id: accountId } })
  if (!a || a.deletedAt) throw new ApiError(404, "Payout account not found", "NOT_FOUND")
  return {
    bankCode     : decryptOptional(a.bankCode),
    branchCode   : decryptOptional(a.branchCode),
    accountNumber: decryptOptional(a.accountNumber),
    swiftCode    : decryptOptional(a.swiftCode),
    iban         : decryptOptional(a.iban),
    routingNumber: decryptOptional(a.routingNumber),
    mobileNumber : decryptOptional(a.mobileNumber),
  }
}

//* ─── Manual verification: proof-document endpoints ──────────────────────

/** Country-driven: which verification path applies, and what to upload. */
export async function getMerchantPayoutVerificationRequirement(merchantId: string) {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { countryId: true },
  })
  if (!merchant) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  return getPayoutVerificationRequirement(merchant.countryId)
}

/**
 * Presign a proof upload. Refuses outright in a PROVIDER-mode country —
 * the two paths are separate, so there is no "upload a document anyway".
 */
export async function presignMerchantPayoutProof(
  merchantId    : string,
  input       : { countryPaymentMethodId: string; documentTypeId: string; fileName: string; mimeType: string },
) {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { countryId: true, status: true },
  })
  if (!merchant) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  if (merchant.status !== "ACTIVE") throw new ApiError(403, "Your account has been deactivated", "ACCOUNT_INACTIVE")

  const requirement = await getPayoutVerificationRequirement(merchant.countryId)
  if (requirement.mode !== "MANUAL") {
    throw new ApiError(
      400,
      "Bank accounts in your country are verified automatically — no document is needed",
      "PROOF_NOT_REQUIRED",
    )
  }

  // The method decides the storage folder (payout-docs/<method>/<merchantId>/…)
  // and is validated as this country's own, ACTIVE and OUTBOUND first — a
  // method id from elsewhere can never steer the key.
  const method = await assertValidPayoutMethod(input.countryPaymentMethodId, merchant.countryId)

  return presignPayoutProofUpload(merchantId, merchant.countryId, method.paymentMethod.type, {
    documentTypeId: input.documentTypeId,
    fileName      : input.fileName,
    mimeType      : input.mimeType,
  })
}

//* ─── Payout destination ────────────────────────────────────────────────

/**
 * WHERE a merchant's money actually goes — the single resolver every future
 * payout run must call, so "which account?" is answered in one place rather
 * than re-derived per caller.
 *
 * The model matches how marketplaces actually work (Stripe Connect's
 * `default_for_currency`, Jumia's "preferred payment instrument"): a merchant
 * may keep SEVERAL payout accounts on file, but exactly one is the live
 * destination. Uber Eats / DoorDash present the same thing with the list
 * hidden — one bank account per store, replaceable.
 *
 * Returns null when there is no payable destination (none added, none
 * verified yet, or the merchant is on payout hold) — callers must treat that
 * as "cannot pay", never as "pay the first row you find".
 */
export async function resolvePayoutDestination(merchantId: string) {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { payoutHoldStatus: true },
  })
  if (!merchant) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  // A merchant-level hold blocks every account, not just the default one.
  if (merchant.payoutHoldStatus === "HELD") return null

  return prisma.merchantPayoutAccount.findFirst({
    where: {
      merchantId,
      isActive          : true,
      deletedAt         : null,
      verificationStatus: PayoutVerificationStatus.VERIFIED,
    },
    // isDefault first; a verified account with no default set (possible only
    // transiently) still resolves rather than blocking a payout.
    orderBy: [{ isDefault: "desc" }, { verifiedAt: "asc" }],
    include: {
      countryPaymentMethod: {
        include: { paymentMethod: { select: { type: true, code: true, name: true } } },
      },
    },
  })
}
