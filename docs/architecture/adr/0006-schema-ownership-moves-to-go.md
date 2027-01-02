# ADR-0006 — Schema ownership moves to the Go repository (Atlas · sqlc · pgx)

**Status:** Accepted · 2026-12-03 · Supersedes ADR-0004 §1 and the ADR-0004 *Consequences* paragraph about a schema snapshot.

## Context
ADR-0004 kept Prisma as the schema owner until Express is retired. The product owner decided instead to move ownership first, before any Go business module, so Go's query tooling is built on the real schema from day one rather than on a snapshot. The analysis is `backend/docs/recon/01-database-recon.md`.

## Decision
1. **`backend/` (the Go repository) is the only place the database structure changes.**
   - The desired state is plain Postgres DDL in `backend/db/schema/`.
   - `atlas migrate diff` generates versioned migrations into `backend/db/migrations/`. Each one is read before commit, and an applied migration is never edited.
   - `atlas migrate apply` is the only thing that changes a database.
   - We use the standard Atlas binary on the free plan; no Atlas Pro features (triggers, functions, views, extensions, sequences, domains).
   - *Amended 2026-12-23 (merchant Part 3):* two triggers and their one function exist, written by hand in the migration. `schema.sql` cannot hold them on the free plan, and Atlas neither compares nor drops them, so a Go test does (§6).
   - *Amended 2026-12-08 (Go ADR-0004, `backend/docs/adr/0004-postgis-adoption.md`):* one extension, **PostGIS**, is allowed. It is created **outside Atlas**, in schema `extensions`, by the database image's init script (by hand on an older volume); `backend/db/schema/` uses its types and functions schema-qualified and never describes the extension.
2. **Go reads and writes with sqlc + pgx.** sqlc reads `backend/db/migrations/`.
3. **Express keeps `@repo/db` (`packages/database`) as a Prisma *client* only.**
   - **`schema.prisma` is maintained by hand**, and its comments are kept. A Go migration that touches a table Express uses comes with the matching hand edit.
   - **`pnpm db:check`** (`prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`, read-only) must exit 0 against an Atlas-built database. Running it is manual for now; CI comes later.
   - **Never run `prisma db pull`.** On this schema it deletes every `//` comment and emits an invalid schema (P1012). It also turns three relations into one-to-one because of unique indexes in the database. This happens from the Prisma-built database too (`backend/docs/recon/02-parity-report.md` §5).
   - Prisma's diff ignores partial indexes and CHECK constraints. That is fine: those belong to Atlas (§6).
   - `prisma/migrations` and the `migrate` scripts are retired (stage 6, step 6).
4. **The baseline is a parity copy of today's schema.** Same quoted PascalCase tables and camelCase columns, enum types and value order, constraint and index names, `TEXT` ids and `TIMESTAMP(3)` columns.
   - These physical names are **permanent**, for existing and new tables: there is no snake_case migration (decided 2026-12-04, Go ADR-0002 §3.6).
   - `timestamptz` is a high-priority follow-up.
5. **`id` and `updatedAt` have database defaults:** `DEFAULT (gen_random_uuid())::text` on the 66 uuid ids and `DEFAULT CURRENT_TIMESTAMP` (the same as `now()`) on the 46 `updatedAt` columns. No trigger sets either.
   - `schema.prisma` mirrors them as `@default(dbgenerated("(gen_random_uuid())::text"))` and `@default(now()) @updatedAt`, so `db:check` stays green. Prisma therefore lets Postgres generate ids; both are uuid v4 `TEXT`.
   - Go may supply ids or rely on the default.
   - The default covers inserts only, so **every UPDATE still sets `updatedAt`**. Prisma does this through `@updatedAt`; Go must do it in SQL.
6. **Hand-written database objects are part of the schema contract.** They must exist in `backend/db/schema/` by name:

   | Object | Kind | Rule |
   |---|---|---|
   | `AdminUserScope_shape_check` | CHECK | scope type matches which of `countryId`/`marketplaceAreaId` is set (GLOBAL neither, COUNTRY the country, MARKET both; slice 13 replaced `cityId`) |
   | `AdminUserScope_marketplaceAreaId_countryId_fkey` | composite FK → `MarketplaceArea(id, countryId)` (`MarketplaceArea_id_countryId_key`) | a MARKET scope's country is its area's; ON DELETE RESTRICT. Prisma mirrors it as a relation, so `db:check` compares it |
   | `AdminUserScope_one_scope_per_admin` | partial unique index | one scope per admin (`WHERE "adminUserId" IS NOT NULL`) |
   | `CountryTaxRate_one_standard_per_country` | partial unique index | one ACTIVE standard rate per country |
   | `ConsumerMarket_one_default_per_customer` | partial unique index | one default market per customer |
   | `MenuItem_merchantId_name_live_key` | partial unique index | dish names unique among live (`deletedAt IS NULL`) rows |
   | `MenuSection_merchantId_name_live_key` | partial unique index | section names unique among live rows |
   | `MerchantUser_email_active_key` | partial unique index | merchant user emails unique among non-deleted rows (`WHERE NOT "isDeleted"`); Go ADR-0002 §2.9, slice 8E |
   | `ConsumerAccount_email_active_key` | partial unique index | customer emails unique among accounts that are not `DELETED`; Go ADR-0002 §2.9, slice 8E |
   | `ConsumerAccount_erased_when_deleted_check` | CHECK | a `DELETED` customer has no email, name or phone, and any other has an email; Go ADR-0002 §9, Customer Part 3. Prisma only sees that `email` is nullable |
   | `MerchantDocument_…_current_key`, `…_pending_key` (merchant), `…_applicationId_documentTypeId_current_key`; `OutletDocument_…_current_key`, `…_pending_key` | partial unique indexes | one document in force and one waiting per owner and document type; merchant PLAN Part 3 |
   | `DocumentRequirement_open_key` | partial unique index on expressions | one open-ended version per document type, city, business type and operating format; Part 3 |
   | `MerchantSuspension_merchantId_compliance_open_key`, `OutletSuspension_outletId_compliance_open_key` | partial unique indexes | one open compliance suspension per merchant and outlet; Part 3 |
   | `MerchantComplianceCase_merchant_documentTypeId_open_key`, `…_outlet_documentTypeId_open_key` | partial unique indexes | one unresolved case per subject and document type; Part 3 |
   | `OutletInspection_outletId_active_key` | partial unique index | one inspection under way per outlet; Part 3 |
   | `DocumentDecision_append_only`, `ApplicationRequirementSet_append_only` (function `refuse_change_append_only`) | triggers, **in the migration only** | the database refuses UPDATE and DELETE; `TestAppendOnlyRecords`; Part 3 |
   | `ApplicationRequirementSet_*_check`, `DocumentDecision_*_check`, `DocumentRequirement_*_check`, `*_content_check` | CHECKs | what a snapshot, a decision, a requirement and a sealed file must carry; Part 3 |

   The table lists the objects both repositories have had to know about. The merchant Parts' other constraints are commented where they stand in `backend/db/schema/schema.sql`.

7. **Seeds and `create-super-admin` stay in TypeScript** in `@repo/db` until IAM moves. They are data, not structure. *(8F-2, 2026-12-05: IAM moved; the admin catalog, system user and super-admin bootstrap are now the Go backend's `admincatalog sync` and `cmd/superadmin`. The other seeds stay in TypeScript.)*
8. **Dev data is dropped and rebuilt.** Old migrations are not marked as applied. Clerk dev users and the dev bucket are wiped by hand before the cutover.

## Transition
- Until the cutover (PROGRESS, stage 6 step 7), the dev database is still the Prisma-migrated one. **There is no schema change in either tool until then**, beyond the planned baseline and defaults, so the two descriptions cannot drift.
- At the cutover the dev database is rebuilt by `atlas migrate apply`, and it runs from `backend/compose.yaml`.

## Consequences
- ADR-0004 §2–§7 still hold: one writer per table, Go supplies what Prisma supplied, optimistic concurrency, single-flight job keys, permissions as seed data. Its §4 now points here for the object list.
- A schema change that touches a table Express uses is one piece of work: the Go migration, the matching `schema.prisma` edit, a green `db:check`, and the Express update.
- No `migrate down` on the free plan. Rollback is a forward migration, or restoring a dump.
