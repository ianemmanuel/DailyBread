# ADR-0004 — Rules while Express and Go share one Postgres database

**Status:** Accepted · 2026-12-02 · §1 and the schema-snapshot consequence **superseded by [ADR-0006](0006-schema-ownership-moves-to-go.md)** (2026-12-03). §2–§7 still hold.

## Context
The Go backend will be built while Express keeps running against the same database. Two writers with two ORMs can corrupt data in ways neither one's tests catch.

## Decision
1. ~~**One schema owner.** Prisma (`packages/database`) owns the schema and the migration history. Go never creates, alters or migrates shared tables. A schema change Go needs is a Prisma migration in the Turborepo, merged first.~~ **Superseded by ADR-0006:** there is still one schema owner, but it is now `backend/` (Atlas).
2. **One writer per table at a time.**
   - A capability moves to Go with **all** of its writes: routes, webhooks, scheduled jobs and backfills, switched in one cutover.
   - Go may *read* a table Express still writes. It may not *write* it.
   - No dual writes. No "write both, compare later".
   - **Exception, recorded 2026-12-04 (Go ADR-0002 §3.2a): column-disjoint writers on the principal tables during the IAM transition.** From slice 8E the Go backend's Clerk webhooks and first-request provisioning write `MerchantUser` and `ConsumerAccount` while Express keeps writing other columns of the same rows. Each writer updates only its own listed columns plus `"updatedAt"`; no column has two writers, except `ConsumerAccount.status`, which both write only conditionally (Go: `WHERE status <> 'DELETED'`; Express suspend/reinstate: `WHERE status = <the status it read>`). The column lists are in `backend/docs/table-ownership.md`. The exception ends when the owning modules move to Go (admin identity in 8F; the customer and merchant ports).
3. **Go supplies what Prisma supplied in the client.**
   - `id` for 66 models. Since ADR-0006 the database has a default (`gen_random_uuid()::text`); Go may supply its own or rely on it.
   - `updatedAt` for 46 models. There is no trigger, and a default (ADR-0006) covers inserts only, so every UPDATE sets it.
   - Enum values exactly as Postgres defines them.
   - Quote every identifier: tables are PascalCase, columns camelCase.
4. **Hand-written constraints are part of the contract.** There are eight (one CHECK and seven partial unique indexes), listed in ADR-0006 §6. This section first listed only two. Go tests must exercise them, and adding one is a change to `backend/db/schema/` plus a line in ADR-0006.
5. **Optimistic concurrency stays the house pattern.** Conditional `UPDATE … WHERE status = $expected` / `updatedAt = $expected`, with a 409 on zero rows, never last-write-wins.
6. **Scheduled jobs are single-flight.** Every job takes a Postgres advisory lock for its tick (`apps/backend/src/jobs/singleFlight.ts`), so Express and Go, or two processes of either, never double-run a job during a cutover. Go must use the **same key**: `pg_try_advisory_xact_lock(hashtext('job:<name>'))`. Current Express name: `merchant-ops-notifications`. *(Merchant PLAN Part 3: `document-expiry`, `outlet-compliance` and `compliance-case-sync` are gone; the Go backend's jobs are `compliance-outlet-clearance` and `compliance-stale-cases`. Deployment stops the old Express backend first, so they never overlap.)*
7. ~~**Permissions remain seed data in `@repo/db`.** A permission key Go checks must exist in `permissions.data.ts` first.~~ **Superseded by Go ADR-0002 §3.4** at the 8F-2 cutover (2026-12-05): the catalog is the Go backend's (`admincatalog sync`); a key Go or Express checks is added to the Go catalog first, then used.

## Consequences
- ~~The Go repository needs a schema snapshot … When Express is retired, schema ownership moves to Go in one planned step.~~ Superseded by ADR-0006: ownership moves now, and sqlc reads Go's own migrations, so no snapshot is needed.
