# Terminology inventory — Vendor → Merchant

**Done:** 2026-12-02 (Stage 3). **Decision:** ADR-0001. **Mapping:** `vendor`→`merchant`, `Vendor`→`Merchant`, `VENDOR`→`MERCHANT`, plurals included.

The mapping is applied mechanically and case-preserving, so every renamed identifier can be predicted from the old one. There are no synonyms and no partial renames.

## Scope of the change

| Layer | Old | New | Persisted? | Contract? | External? |
|---|---|---|---|---|---|
| Tables (17) | `VendorAccount`, `VendorUser`, `VendorProfile`, `VendorApplication`, `VendorAppeal`, `VendorDocument`, `VendorPayoutAccount`, `VendorType`, `VendorTypeCountry`, `DocumentTypeVendorType`, `VendorComplianceCase`, `VendorComplianceWaiver`, `VendorNotification`, `VendorCommissionConfig`, `VendorCommissionRateHistory`, `VendorProfileCuisine`, `VendorProfileDietaryTag` | `Merchant…` | yes (migration) | — | — |
| Columns (33) | `vendorId`, `vendorTypeId`, `vendorAccountId`, `vendorProfileId`, `vendorDocumentId`, `vendorDisabledAt`, `vendorUpdatedAt`, `otherVendorType`, `readyForVendorOnboarding`, `vendorOnboardingReadyAt`, `vendorOnboardingReadyById` | `merchant…` | yes | yes (DTO fields) | — |
| Enum types (4) | `VendorStatus`, `VendorTypeStatus`, `VendorApplicationStatus`, `VendorNotificationType` | `Merchant…` | yes | yes | — |
| Enum values (4) | `DocumentScope.VENDOR`, `DiscountFunding.VENDOR`, `TaxRemitter.VENDOR`, `MarketSignalType.VENDOR_INTEREST` | `MERCHANT`, `MERCHANT_INTEREST` | yes | yes | — |
| Constraints / indexes | 55 / 86 carrying the word | renamed to Prisma's derived names | yes | — | — |
| Permission keys | 44 × `vendors:*`, `settings:vendor_types:{read,write}`; module `vendors` | `merchants:*`, `settings:merchant_types:*`, `merchants` | yes (UPDATE in place; grants keep their `permissionId`) | yes | — |
| Admin role | `vendor_ops` | `merchant_ops` | yes | yes | — |
| Audit verbs / entity types | `vendor_account.*`, `vendor_application.*`, `VendorAccount`, … | `merchant_…`, `Merchant…` | yes (history rewritten, §Data) | — | — |
| Merchant API | `/api/vendor/v1/*` | `/api/merchant/v1/*` | — | **yes** | — |
| ERP API | `/api/admin/v1/vendors/*`, `/vendor-types`, `/vendor-reviewers` | `/merchants/*`, `/merchant-types`, `/merchant-reviewers` | — | **yes** | — |
| Public API | `/api/meta/v1/vendor-types` | `/merchant-types` | — | **yes** | — |
| Clerk webhook | `/webhooks/clerk/vendor` | `/webhooks/clerk/merchant` | — | — | **yes: Clerk dashboard endpoint URL must be changed** |
| Clerk app type | `"vendor"` (`ClerkAppType`, `req.auth.app`) | `"merchant"` | — | — | issuer and keys unchanged; only our label |
| Backend env | `CLERK_VENDOR_{ISSUER,JWKS_URL,SECRET_KEY,PUBLISHABLE_KEY,WEBHOOK_SECRET}`, `VENDOR_DASHBOARD_URL` | `CLERK_MERCHANT_*`, `MERCHANT_DASHBOARD_URL` | local `.env` keys renamed, values untouched | — | deployment config |
| Backend module | `src/modules/vendor`, `src/jobs/vendor`, `constants/vendor.ts` | `merchant` | — | — | — |
| Merchant app | `apps/vendor-dashboard` (package `vendor-dashboard`) | `apps/merchant-dashboard` | lockfile importer key | — | — |
| Shared types | `@repo/types/vendor-app`, `domain|backend|frontend|enums/vendor.ts` | `/merchant-app`, `merchant.ts` | — | yes | — |
| ERP pages | `/vendors`, `/vendor-categories`, `/countries/[c]/vendors`, `/vendor-applications`, … | `/merchants`, `/merchant-categories`, … | — | bookmarks only | — |
| Cookie | `db-vendor-sidebar-collapsed` | `db-merchant-sidebar-collapsed` | browser | — | resets once |
| R2 key prefix (new uploads) | `vendors/<userId>/documents/…` | `merchants/<userId>/documents/…` | existing objects keep old keys | — | — |
| Clerk metadata | `publicMetadata.vendorApplicationStatus` | renamed, then removed in Stage 4 (never read) | in Clerk | — | stale key on existing users is inert |
| UI copy | "Vendor", "Vendors", "vendor-facing" | "Merchant", … | — | — | — |

The mechanical pass touched 848 files (12,471 replacements) and 172 paths. Migration: `20261202090000_merchant_terminology`.

## Data

The migration rewrites, with the same mapping:
- `AdminPermission.key/module/description`
- `AdminRole.name/displayName/description`
- `AdminActionReason.label/description/appliesTo` (the audit verbs a reason applies to)
- `PaymentMethod.description` (seeded copy)
- `AuditLog.action/entityType/changes/metadata`
- `AdminNotification.metadata`

Audit history is rewritten deliberately. The verbs, entity names and JSON field names are machine vocabulary that ERP filters and reason mappings match on. This is a development database with no external auditors.

## What legitimately still says "vendor"

| Where | Why it stays |
|---|---|
| `packages/database/prisma/migrations/2026{01..10}*/` | historical migrations are never edited |
| `schema.prisma` comment on `externalAuthId`: "not the vendor that fills it" | third-party supplier (Clerk) |
| `CLAUDE.md`: "named for the role, not the vendor" | same: identity supplier |
| "vendored" (`CLAUDE.md`, both apps' `globals.css`) | code copied into the repo (shadcn) |
| `pnpm-lock.yaml`: `victory-vendor` | an npm package (recharts dependency) |
| `MerchantDocument.storageKey` value `vendors/…` (1 row) | an R2 object's real key; changing the row would orphan the object |
| `OutletInspection.notes` (1 row) | free text written by an admin |
| `docs/architecture/assessment.md` | records the pre-rename system |
| `out/` | stale, gitignored `turbo prune` output from July. Safe to delete |

# Menu words (2026-12-27)

| Use | For | Older word | Physical name (permanent) |
|---|---|---|---|
| **Menu Item** | A Merchant's reusable definition of something it sells | Dish | `MenuItem` |
| **Outlet Offering** | One Menu Item sold at one Outlet | Listing | `Meal` |

- Decision D-11 in `backend/docs/menu/` (architecture v0.2 §2).
- New documents, code and APIs use the first column. Screens say *Item*, and *Listing* for one item at one location. Older words stay in permission keys (`merchants:meals:*`), audit actions (`meal.hidden`), ERP URLs (`/meals/dishes`) and the Express code that is left.
