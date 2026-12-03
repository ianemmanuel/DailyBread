# Modernization progress

Resume here. Stage briefs came from the product owner. Decisions are in `adr/`, the system review is in `assessment.md`, and the rename inventory is in `terminology.md`.

| Stage | Status |
|---|---|
| 1. Workspace | **Done** 2026-12-02 |
| 2. Assessment | **Done** 2026-12-02 |
| 3. Merchant terminology | **Done** 2026-12-02 |
| 4. Stabilization | **Done** 2026-12-02. Its pending migration is made moot by stage 6 (below) |
| 5. Database recon | **Done** 2026-12-03 — `backend/docs/recon/01-database-recon.md` |
| 6. Database ownership move | **In progress** — part 1 (steps 0–5) |
| 7. Go foundation | not started — needs explicit instruction |

## 1 — Workspace
- The workspace is `Documents/dailybread/` (it was `dev/`). It holds `DailyBread/` (Git) and `backend/`, the Go repository (Git from stage 6; briefly named `dailybread-backend/`).
- The workspace `CLAUDE.md` holds product-wide rules and how to launch sessions; `DailyBread/CLAUDE.md` points to it.
- `db-backups/` holds a `pg_dump` taken before the rename migration.

## 2 — Assessment
`assessment.md`. Baseline before any change:
- typecheck 5/5
- backend 1134, vendor app 68, ERP 48 tests
- lint fails in all three Next apps with 67 pre-existing warnings (`--max-warnings 0`)

## 3 — Merchant terminology
- Mechanical rename: 848 files, 172 paths.
- Migration `20261202090000_merchant_terminology`:
  - verified on a restored copy of the dev DB (row, grant and foreign-key counts match),
  - verified by a full replay on an empty DB,
  - applied to dev; `migrate diff` is empty.
- The admin seed is idempotent against the renamed data: 98 permissions, 7 roles, 24 reasons, no duplicates.
- Typecheck 5/5. Tests: backend 1134, merchant app 68, ERP 48. Two sort-order expectations were updated.
- **Found and fixed in passing:** the root `.gitignore` entry `coverage` was ignoring the source route `apps/merchant-dashboard/app/api/cities/[cityId]/coverage/route.ts`, so it had never been committed. The pattern is now anchored, and the file shows as untracked until committed.
- **Manual action outstanding:** change the Clerk merchant app's webhook endpoint to `/webhooks/clerk/merchant`, and rename deployment env keys `CLERK_VENDOR_*` to `CLERK_MERCHANT_*` (local `apps/backend/.env` already done).

## 4 — Stabilization
What landed is in `assessment.md` §12, *Stage 4 outcome*.

Final verification, all run 2026-12-02:
- typecheck 5/5
- tests: backend 1147, merchant app 68, ERP 48
- smoke: 19/19 scripts, 1,052 checks, 0 failed, 0 dropped audit events (Stage 3 run: 18 scripts, 1,034 checks; an earlier report of 1,169 / 1,152 was mis-summed)
- builds 4/4
- lint unchanged at 67 pre-existing warnings

**Awaiting approval:** the migration `20261202100000_derive_outlet_temporary_closure` (drops `Outlet.isTemporarilyClosed`) is written but **not applied** to the dev DB, because it is destructive. The code no longer reads or writes the column, so leaving it costs nothing. To apply: `npx prisma migrate deploy` in `packages/database`, then `migrate diff` must be empty.
Evidence (2026-12-03): applied to a scratch copy of the dev DB, all 19 smoke scripts passed there (1,055 checks), including manual close, early reopen, clock-based reopen and "closure touches no lifecycle field or operating hours". Reversal: re-add the column `BOOLEAN NOT NULL DEFAULT false` and set it from `"temporarilyClosedUntil" > now()`. Nothing is lost, because every row's flag equals that expression today.

## Before Stage 5 (status 2026-12-03)
1. ~~Apply (or reject) the pending migration above.~~ Moot: the dev DB is rebuilt from the Atlas baseline at the stage-6 cutover.
2. Change the Clerk merchant app's webhook endpoint to `/webhooks/clerk/merchant`. **Deferred with IAM.**
3. ~~Commit this work, including the untracked `coverage/route.ts`.~~ Done (merged; `coverage/route.ts` is tracked).
4. Decide merchant memberships (ADR-0005, Open). **Deferred with IAM.**
5. Decide where the OpenAPI spec lives (ADR-0003, Open) and the CI runner. Open.

## 5 — Database recon
`backend/docs/recon/01-database-recon.md` (read-only). It covers 79 models, 56 enums and 96 Prisma migrations (the report first said 104), the six hand-written DB objects, every consumer of `@repo/db` (Express only, no Next app), and Atlas/sqlc/Prisma introspection behaviour.

The product owner's answers became **ADR-0006**:
- keep `packages/database`;
- keep the PascalCase/camelCase names, with snake_case decided before the first Go module writes SQL;
- `id`/`updatedAt` get database defaults (`gen_random_uuid()::text`, `CURRENT_TIMESTAMP`), with no triggers;
- seeds stay in TypeScript;
- dev data is dropped, and Clerk dev users and the bucket are wiped by hand;
- `schema.prisma` stays hand-maintained and is checked by `db:check` (decided after recon 02 showed `db pull` breaks it); CI comes later;
- `TEXT` ids and `TIMESTAMP(3)` stay, with `timestamptz` a high-priority follow-up;
- the standard Atlas binary, free plan.

## 6 — Database ownership move
Plan: recon §3. Part 1 is steps 0–5 (toolchain, docs, Go repo, parity spike, Express on the Atlas-built DB, the defaults migration). Part 2 is steps 6–8 (slim `@repo/db`, cut over the dev DB, clean-up) and needs its own instruction. Results: `backend/docs/recon/02-parity-report.md`.

**Schema freeze** until the cutover: no schema change in Prisma or Atlas beyond the planned baseline and defaults.

**Follow-ups:**
- `timestamptz` (high priority);
- snake_case decision (before the first Go module's SQL);
- run `db:check` in CI;
- `uuid` ids, which need id validation in Express first.
