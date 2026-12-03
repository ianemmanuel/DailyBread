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
2. **Go reads and writes with sqlc + pgx.** sqlc reads `backend/db/migrations/`.
3. **Express keeps `@repo/db` (`packages/database`) as a Prisma *client* only.**
   - `schema.prisma` is regenerated from the live database by **re-introspection** (`prisma db pull` into the committed schema, **never `--force`**). That keeps `@default(uuid())`, `@updatedAt`, `@relation` names and comments.
   - `prisma/migrations` and the `migrate` scripts are retired at the cutover.
   - Running `db:pull` after a Go migration is manual for now; a CI drift check comes later.
4. **The baseline is a parity copy of today's schema.** Same quoted PascalCase tables and camelCase columns, enum types and value order, constraint and index names, `TEXT` ids and `TIMESTAMP(3)` columns.
   - snake_case is decided before the first Go module writes SQL.
   - `timestamptz` is a high-priority follow-up.
5. **`id` and `updatedAt`:** the application supplies both (as ADR-0004 §3 requires), **and** the database has defaults: `gen_random_uuid()::text` on the 66 uuid ids and `now()` on the 46 `updatedAt` columns. There are no triggers. The default covers inserts only; an UPDATE still sets `updatedAt`.
6. **Hand-written database objects are part of the schema contract.** They must exist in `backend/db/schema/` by name:

   | Object | Kind | Rule |
   |---|---|---|
   | `AdminUserScope_shape_check` | CHECK | scope type matches which of `countryId`/`cityId` is set |
   | `AdminUserScope_one_scope_per_admin` | partial unique index | one scope per admin (`WHERE "adminUserId" IS NOT NULL`) |
   | `CountryTaxRate_one_standard_per_country` | partial unique index | one ACTIVE standard rate per country |
   | `ConsumerMarket_one_default_per_customer` | partial unique index | one default market per customer |
   | `MenuItem_merchantId_name_live_key` | partial unique index | dish names unique among live (`deletedAt IS NULL`) rows |
   | `MenuSection_merchantId_name_live_key` | partial unique index | section names unique among live rows |

7. **Seeds and `create-super-admin` stay in TypeScript** in `@repo/db` until IAM moves. They are data, not structure.
8. **Dev data is dropped and rebuilt.** Old migrations are not marked as applied. Clerk dev users and the dev bucket are wiped by hand before the cutover.

## Transition
- Until the cutover (PROGRESS, stage 6 step 7), the dev database is still the Prisma-migrated one. **There is no schema change in either tool until then**, so the two descriptions cannot drift.
- At the cutover, `prisma/migrations` is deleted and the dev database is rebuilt by `atlas migrate apply`.

## Consequences
- ADR-0004 §2–§7 still hold: one writer per table, Go supplies what Prisma supplied, optimistic concurrency, single-flight job keys, permissions as seed data. Its §4 now points here for the object list.
- A schema change that touches a table Express uses is one piece of work: the Go migration, `db:pull`, and the Express update.
- No `migrate down` on the free plan. Rollback is a forward migration, or restoring a dump.
