# Progress

Resume here. Stage briefs came from the product owner. Decisions are in `adr/` (and the Go backend's `backend/docs/adr/`), the system review is in `assessment.md`, the rename inventory in `terminology.md`, and deliberately deferred work in `deferred.md`. The `CLAUDE.md` files hold rules only; status lives here.

## Current status (2026-12-07)

- **Modernization:** the Go backend serves the three session endpoints, every Clerk webhook (merchant, customer and, since the 8F-2 cutover, admin) with first-request provisioning, every admin identity route (`/api/admin/v1/users*`, reads and writes), reviewer availability (`/api/admin/v1/merchant-reviewers*`) and `lastSeenAt`, and owns the admin permission catalog and the super-admin bootstrap. Express serves everything else and has no admin identity code (deleted 2026-12-07). **IAM is complete.**
- **IAM hardening (2026-12-07):** `backend/docs/recon/05-iam-hardening.md` (ASVS / enterprise gap analysis, 8F §8 triage). Every FIX NOW code item is merged: **PR A** Go #36 (out of scope is 404, frozen and role-less targets refused, body errors 400, no `externalAuthId` served), **PR B** Go #37 + DailyBread #73 (the generic transactional outbox `platform/outbox` + table `OutboxMessage`; suspend/deactivate commit first and revoke in Clerk with retries; deactivate revokes invitations; `task superadmin -- -lock/-unlock`), **PR C** Go #38 (Express's rate limits in Go, plus Clerk-action and webhook tiers). Open: the owner's operator checklist (admin Clerk instance in Restricted sign-up mode; per-environment `CLERK_ADMIN_*` secrets; `TRUST_PROXY` / `INTERNAL_PROXY_SECRET` in the Go `.env`), MFA (launch gate), and the LATER items in the report.
- **Now:** IAM (stage 8) is **complete** (8F-2 cut over and verified 2026-12-07, Express identity code deleted the same day). The next capability to move is not yet chosen. Open follow-up: `cmd/dualrun` loses its Express side (its job ended with the code), recorded in the Go repository.
- **Geography** (plan: `backend/docs/geography/02-plan.md`): **slice 1, PostGIS foundation (2026-12-08)**. Development and CI databases run the public image `ghcr.io/ianemmanuel/dailybread-postgres` (Go `deploy/postgres/`, Go #42); no spatial column or table yet. A volume made before it needs `backend/docs/plans/postgis-volume.md`, run only on approval. **Slice 2, Region/ServiceArea/DeliveryZone retired:** 22 admin routes and their types deleted; Go migration `20261208150539_retire_region_service_area_delivery_zone` drops the three tables, `Country.regionId` and `MealPlanBatchZone.deliveryZoneId`, and adds `Country.updatedAt`. Merged (Go #44, #77) and applied to the dev database; the ERP countries home, launch queue and Kenya detail page load with no region field. **Slice 3, country reads in Go (2026-12-08, merged: Go #45, DailyBread #79):** the gateway sends GET-only C1 `/api/admin/v1/countries`, C3 `/api/admin/v1/countries/{ref}` and P7 `/api/meta/v1/countries` to Go (`@goCountryReads`, one path segment, so every `/countries/{ref}/…` route and every write stays in Express until slice 4). `task session-diff`: 719 requests byte-equal, 55 expected differences ((a) out of scope 404 instead of 403 `SCOPE_FORBIDDEN`, G-5; (b) a CITY admin gets no `_count`/`checklist`, decision 9), 0 unexpected; all 19 readiness reasons produced. Live-check through the gateway 26/26. Go reads Merchant Management, a new read-only Compliance module and a **TEMPORARY** Finance readiness copy (decision 10), held equal to Express by `finance.readiness.cases.json`. Express's C1/C3/P7 handlers deleted; the ERP copes with an absent `_count`. The ERP country pages and the merchant onboarding list were checked through the gateway. **Slice 4, country writes in Go (2026-12-08, merged: Go #46, DailyBread #80):** Go is the sole writer of `Country`. The gateway sends PATCH-only C4–C10 (`/api/admin/v1/countries/{ref}/` `activate`, `deactivate`, `[not-]ready-for-merchants`, `[not-]ready-for-customers`, `inspection-policy`) to Go (`@goCountryWrites`); every other `/countries/{ref}/…` route stays in Express. Each write, its `AuditLog` row and (C4–C9) a `geography.country.changed` outbox event commit in one transaction, conditional on the `updatedAt` read (409 `CONCURRENT_MODIFICATION`). `task dual-run`: 93 steps, 80 equal, 13 expected (Go's outbox event; a malformed body from a caller without the permission: Express 500 before auth, Go 403), 0 unexpected; the 8F-2 IAM scenarios now retire from the route manifest. Live-check through the gateway passes (a Kenya inspection-policy change and revert). Express's country write services, handlers and routes deleted; `country-writes.guard.test.ts` and Go's `TestGoIsTheSoleWriterOf` hold the single writer (two bootstrap seeds excepted, reference columns only; the Kenya dev script no longer activates). C2 and C14 stay in Express for the Merchant Management migration (`backend/docs/backlog/merchant-migration.md`). **Slice 5, MarketplaceArea (2026-12-09, **merged**: Go #47 `0833515`, DailyBread #81 `790f903`; a new build, no Express parity):** Go tables `MarketplaceArea` (editable GeoJSON `boundaries` + a generated `extensions.geometry(MultiPolygon,4326)` column, `ST_IsValid` CHECK, GiST index) and append-only `GeographyRevision`, both Go only. Routes `/api/admin/v1/geography/marketplace-areas` (list, get, history, osm-preview, create, update, boundary, policy, authorize, retire, delete-draft), all routed to Go (`@go`). Non-overlap is global, refused with 409 `AREA_OVERLAP` (touching edges allowed) and serialised by a global advisory lock; a concurrent test proves exactly one of two overlapping creates wins. Lifecycle DRAFT → AUTHORIZED → RETIRED; `outletRegistrationEnabled` defaults to false and is set with the external-delivery switches on `/policy`. Scope: GLOBAL all, COUNTRY its own, CITY none (fail closed), out of scope 404. Registration eligibility exists only as a store query with DB tests (slice 8 routes it). New catalog keys `settings:zones:set_capabilities`, `settings:restrictions:read|write`. ERP `/geography/markets` (list, new, detail with Mapbox draw); its interactive browser walkthrough is **not yet verified** (see below). Slice 5 verification (2026-12-09): `task check` and `pnpm db:check`/`check-types` green against a throwaway Atlas-built database; both CIs green after the Go merge; the dev database is at migration `20261208201653` and `admincatalog sync` is a no-op (the three new keys present). Slice 5's ERP walkthrough was done by hand during slice 6's verification (create a draft, draw and save its boundary, authorize, history all work through the gateway); the scripted gateway pass for slice 5 was not run as a script. **Slice 6, OperationalZone (2026-12-15, merged: Go PR #48, DailyBread PR #83; a new build, no Express parity):** Go table `OperationalZone` (Go migration `20261215131439_operational_zone`; editable GeoJSON `boundaries` + generated `geom`, validity CHECK, GiST index, name unique per area among non-retired zones), Go only, same package as the areas. Routes `/api/admin/v1/geography/operational-zones` (list, get, history, create, update, boundary, capabilities, activate, deactivate, retire, delete-draft), inside the existing `@go` prefix (no Caddy change). Permissions: reads `settings:zones:read`; create, edit, boundary, retire, delete `settings:zones:write`; capabilities, activate, deactivate `settings:zones:set_capabilities` (all already in the catalog). A zone must be covered by its area (`ST_CoveredBy`, refused with 409 `ZONE_OUTSIDE_AREA`, never clipped) and may touch but never overlap a non-retired sibling (409 `ZONE_OVERLAP`); "create from area boundary" is `fromAreaBoundary` on create. Every zone write takes the area boundary lock, so an area boundary change (now refused while a non-retired zone would fall outside it, or while the boundary is cleared under zones that have one), an area retirement (refused while a zone is active) and zone activation serialise; concurrent tests prove one of two overlapping sibling creates wins and that an area shrink racing a zone create never leaves a zone outside. A draft area with any zone cannot be deleted. Lifecycle DRAFT → ACTIVE → RETIRED, deactivate returns to DRAFT; a zone that was ever active is retired, never deleted (checked in `GeographyRevision`). Each write commits with its revision, `AuditLog` row and (boundary_changed, capabilities_changed, activated, deactivated, retired) a `geography.operational_zone.changed` event, acknowledged by a no-consumer handler. Scope as the areas (GLOBAL all, COUNTRY its own, CITY none, out of scope 404). The five operating capability flags live on the zone; registration stays on the area. `OperationalZone` joins `TestGoIsTheSoleWriterOf` and `operational-zone-writes.guard.test.ts`; `schema.prisma` and `@repo/types` updated; ERP: a zones panel on the area page and a zone page (capabilities, boundary map, lifecycle, history) with the not-active warning (ADR-0003 §5.2 rule 4). Slice 6 verification (2026-12-15): `task check` green (lint 0 issues) and `pnpm db:check` "No difference detected", `check-types` 5/5, backend vitest 977 and ERP vitest 50, against throwaway Atlas-built databases; migration `20261215131439` applied to the dev database with approval and recorded (4 indexes, 5 constraints present). Through the gateway and the ERP, signed in as a global super admin, by hand: unauthenticated zone routes 401; zone create, boundary draw and save, an out-of-area boundary refused (`ZONE_OUTSIDE_AREA`), the not-active warning, capability switches (a reason dialog on an active zone), activate, deactivate (reason required, back to a draft, delete then refused), boundary edit of an active zone (reason required), retire, history, sibling zones on the map; `ZONE_NAME_TAKEN`, `CONCURRENT_MODIFICATION`, `ZONE_NOT_ACTIVE`, validation and 404 cases. **A bug was found by that run and fixed before merge** (Go `21400c2`): "create from area boundary" skipped the coverage and sibling-overlap checks, so it could add an overlapping live zone. It now resolves the area's boundary inside the transaction, under the lock, and runs the one shared check path; regression tests (which fail on the old code) include concurrent copies. **Not verified:** per-permission 403s and COUNTRY/CITY scope through the gateway (needs non-super-admin accounts; Go tests cover them), and a scripted `task live-check`-style gateway pass (the checks were done by hand). Known minor: saving an unchanged boundary writes a `boundary_changed` revision. **Dev database:** holds two overlapping live zones, `S6 Zone West` and `S6 Overlap` in `S6 Check Area`, created by the bug before the fix; kept for inspection, remediation is a separate decision. `S6 Verify Area` and its zones are verification data. **Slice 7, GeographicRestriction (2026-12-15, in review: Go PR #50, DailyBread PR to follow; a new build, no Express parity):** Go table `GeographicRestriction` (Go migration `20261215144324_geographic_restriction`, additive; CHECKs for exactly one target, at least one effect, `endsAt > startsAt`, lift columns together, the category set and a valid own geometry), Go only. Routes `/api/admin/v1/geography/restrictions` (list by derived state, get, create, modify, lift, history), inside the existing `@go` prefix (no Caddy change); no DELETE exists. Reads `settings:restrictions:read`, writes `settings:restrictions:write` (keys added in slice 5). A restriction targets exactly one of its own boundary (with a country), a marketplace area or an operational zone; an area or zone target uses that row's geometry when evaluated and nothing is copied. State (SCHEDULED, ACTIVE, EXPIRED, LIFTED) is derived from the clock by one function and a test pins the SQL list filter to it at the exact `startsAt`/`endsAt` instants (active from `startsAt`, already expired at `endsAt`). Modify and lift take the restriction's row lock and are conditional on `updatedAt` and on not lifted or expired, in SQL as well as in the service, so expired and lifted rows are immutable; create share-locks its area or zone target so a retirement cannot slip in. Each write commits revision, `AuditLog` row and `geography.restriction.changed` (created, modified, lifted; acknowledging handler) in one transaction. A zone or area that has restrictions cannot be deleted. Scope as the areas (GLOBAL all, COUNTRY its own, CITY none, out of scope 404). `GeographicRestriction` joins `TestGoIsTheSoleWriterOf`, `geographic-restriction-writes.guard.test.ts` and an arch test that no DELETE of it exists; `schema.prisma` and `@repo/types` updated; ERP: a restrictions list with a map layer (red while active, amber while scheduled, grey once over), a create form (area, zone or a drawn shape; immediate or scheduled) and a detail page (modify, lift or cancel, history). Verification so far: Go build, vet, tests and lint against a scratch Atlas-built database; `pnpm db:check` "No difference detected", `check-types` 5/5, backend vitest 980 and ERP vitest 53 against it. Not yet done: the migration on the dev database (needs approval), the scripted gateway pass and the ERP by hand.
- **Product:** see *Product state* at the end.

| Stage | Status |
|---|---|
| 1. Workspace | **Done** 2026-12-02 |
| 2. Assessment | **Done** 2026-12-02 |
| 3. Merchant terminology | **Done** 2026-12-02 |
| 4. Stabilization | **Done** 2026-12-02. Its pending migration is made moot by stage 6 (below) |
| 5. Database recon | **Done** 2026-12-03 — `backend/docs/recon/01-database-recon.md` |
| 6. Database ownership move | **Done** 2026-12-03 — `backend/docs/recon/02-parity-report.md`, `03-cutover-report.md` |
| 7. Go foundation | **Done** — Go ADR-0001 (`backend/docs/adr/0001-go-modular-monolith-structure.md`) |
| 8. IAM in the Go backend | **Done 2026-12-07** — 8C, 8D, 8E, realm separation, 8F-1, 8F-2 (below) |

## 1 — Workspace
- The workspace is `Documents/dailybread/` (it was `dev/`). It holds `DailyBread/` (Git) and `backend/`, the Go repository (Git from stage 6; briefly named `dailybread-backend/`).
- The workspace `CLAUDE.md` holds product-wide rules and how to launch sessions; `DailyBread/CLAUDE.md` points to it.
- `db-backups/` (outside both repositories) holds `pg_dump`s: before the rename migration, and of the last Prisma-built dev DB before the stage-6 cutover.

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
- ~~**Manual action outstanding:** change the Clerk merchant app's webhook endpoint to `/webhooks/clerk/merchant`~~ (done; confirmed by the Go backend's Svix log, 2026-12-04), and rename deployment env keys `CLERK_VENDOR_*` to `CLERK_MERCHANT_*` (local `apps/backend/.env` already done).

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
2. ~~Change the Clerk merchant app's webhook endpoint to `/webhooks/clerk/merchant`.~~ Done; the Go backend serves it since 8E.
3. ~~Commit this work, including the untracked `coverage/route.ts`.~~ Done (merged; `coverage/route.ts` is tracked).
4. Decide merchant memberships (ADR-0005, Open). **Deferred with IAM.**
5. Decide where the OpenAPI spec lives (ADR-0003, Open) and the CI runner. Open.

## 5 — Database recon
`backend/docs/recon/01-database-recon.md` (read-only). It covers 79 models, 56 enums and 96 Prisma migrations (the report first said 104), the six hand-written DB objects, every consumer of `@repo/db` (Express only, no Next app), and Atlas/sqlc/Prisma introspection behaviour.

The product owner's answers became **ADR-0006**:
- keep `packages/database`;
- keep the PascalCase/camelCase names (later made permanent: no snake_case migration, Go ADR-0002 §3.6, 2026-12-04);
- `id`/`updatedAt` get database defaults (`gen_random_uuid()::text`, `CURRENT_TIMESTAMP`), with no triggers;
- seeds stay in TypeScript;
- dev data is dropped, and Clerk dev users and the bucket are wiped by hand;
- `schema.prisma` stays hand-maintained and is checked by `db:check` (decided after recon 02 showed `db pull` breaks it); CI comes later;
- `TEXT` ids and `TIMESTAMP(3)` stay, with `timestamptz` a high-priority follow-up;
- the standard Atlas binary, free plan.

## 6 — Database ownership move
Plan: recon §3. Part 1 (steps 0–5): `backend/docs/recon/02-parity-report.md`. Part 2 (steps 5–8): `backend/docs/recon/03-cutover-report.md`.

Outcome:
- **One dev database**, `backend/compose.yaml` (port 5432), built by `atlas migrate apply` (baseline + id/updatedAt defaults) and seeded. Atlas's scratch DB is the `atlas-dev` service (5433).
- `@repo/db` is a Prisma client only. There are no Prisma migrations, and `schema.prisma` is hand-maintained and checked by `pnpm db:check`. Never `prisma db pull`.
- Verified on the rebuilt DB: `db:check` 0, check-types 5/5, vitest 1147/68/48, 18 smoke scripts (1,032 checks, 0 failed) plus `customer.cityBrowse` skipped, and ERP sign-in by the product owner.

**Follow-ups:**
- `timestamptz` (high priority);
- ~~snake_case decision~~ decided 2026-12-04: quoted PascalCase tables and camelCase columns are permanent, for existing and new tables (Go ADR-0002 §3.6);
- run `db:check` in CI;
- the rest of the follow-up list is in `backend/docs/recon/03-cutover-report.md` §8;
- `uuid` ids, which need id validation in Express first.

## 8 — IAM in the Go backend (Go ADR-0002, `backend/docs/adr/0002-iam.md`)

| Slice | Status |
|---|---|
| 8C IAM core (verification, principals, admin authority) | **Done** — Go #3 |
| 8D Session endpoints behind the gateway | **Done** — Go #4; `task session-diff` 27/27 |
| 8E Merchant + customer webhooks, inbox, provisioning, monitoring | **Done 2026-12-04** — Go #8 (schema) + DailyBread #56, Go #9, #10, cutover Go #11 + DailyBread (Express merchant/customer webhook code deleted) |
| Realm separation (core + one package per realm, `TestRealmIsolation`) | **Done** — Go #12 |
| 8F-1 Admin identity reads (R1-R8) | **Done** — plan Go #13 (`backend/docs/plans/8F-plan.md`), Go #14 |
| 8F-2 Admin identity writes, admin webhook, catalog, super-admin CLI (one cutover) | **Done 2026-12-07** — **8F-2a** merged unrouted: W1, W5-W8, W13 in Go, the dual-run harness `cmd/dualrun` and Express `CLERK_API_URL` (harness-only). Then harness late-webhook hygiene, and Go's `lastSeenAt` write without `updatedAt` (ADR-0002 §3.5 amended). **8F-2b** merged unrouted: grants W3/W4. **8F-2c** merged unrouted: invite, suspend, reinstate, reactivate, deactivate with the Clerk mutations; every admin-identity write now audits in its own transaction (210 dual-run steps equal, twice). **8F-2d** merged unrouted: the admin webhook (fix #20 declared), reviewer availability A1-A3 with the caseload from Merchant Management, and Go's `lastSeenAt` write behind `IAM_ADMIN_LAST_SEEN` (off until the cutover); 250 dual-run steps equal, twice, with signed webhook deliveries. **8F-2e** merged unapplied: the permission catalog as Go data with a declarative sync (`task admincatalog`; dry run on the dev database: 0 changes), `cmd/superadmin` with fixes #25-#27, and the ERP invite dialog's MFA notice (ADR-0002 §2.5); 262 dual-run steps equal, twice, including both super-admin CLIs. **Cut over 2026-12-07, attempt 4** (Go #33 + DailyBread #71; attempts 1-3 from 2026-12-05 were rolled back by §9, each on a harness or check bug, never on Go behaviour: below; runbook `backend/docs/plans/8F-2-cutover.md`): the gateway sends the identity routes, reviewer availability and the admin webhook to Go; Express no longer writes `lastSeenAt`, the catalog seeds and `db:super-admin` are gone, a guard test forbids any Express write to the admin identity tables or the catalog. Verified the same day (below) and the Express identity code deleted |
| IAM hardening (recon 05): authorization fixes, revocation via outbox + break-glass lock, rate limiting | **Done 2026-12-07** — Go #35 (report), #36 (A), #37 + DailyBread #73 (B), #38 (C); each `task check` green and live-check 25/25 (rehearsal mode); one expectation update (C: `RateLimit-Policy` no longer marks Express) |

8E as cut over:
- The gateway sends every `/webhooks/*` to Go except `/webhooks/clerk/admin` and `/webhooks/flutterwave`. ngrok points at the gateway (`:8080`).
- Go writes `MerchantUser`/`ConsumerAccount` on disjoint columns (ADR-0004 §2 exception, `backend/docs/table-ownership.md`) and appends system `AuditLog` entries when it releases an orphaned principal's email.
- Verified live: Clerk dashboard test events (200, inbox rows), a fresh `+clerk_test` merchant and customer signed up and deleted end to end through Go, `session-diff` 27/27 through the gateway (the two unprovisioned cases now prove first-request provisioning).

8F-1 (the eight admin identity reads, plan §1.1 R1-R8):
- The gateway sends **GET** `/api/admin/v1/users` and `/api/admin/v1/users/*` to the Go backend (`@goIdentityReads`). Every write under those paths, the admin webhook, the catalog sync and the CLI stay in the Express backend until 8F-2 to 8F-4.
- Proof: `task session-diff` now covers 12 admin actors × 91 identity requests against 14 target admins (every status, setup state and lane; stale grants; paging edge cases). It was byte-equal at 1,092/1,092 in the final runs, with cleanup verified 0 rows / 0 Clerk users. The product owner then clicked through the ERP's Identity pages (list, detail, permission options, setup queue, delegable list) through the gateway, with shadow mode comparing each Go response against the Express backend: all matched (the list and detail except the caller's own `lastSeenAt`/`updatedAt`).
- Found on the way: rows that tie on a list's sort key come back in heap order, which the Express backend's own per-request `lastSeenAt` write changes. Neither implementation orders ties stably; the harness fixtures avoid exact ties.

8F-2 as cut over (runbook `backend/docs/plans/8F-2-cutover.md`, outcome in its §11):
- The gateway sends the admin identity routes (`/api/admin/v1/users*`, reads and writes), reviewer availability (`/api/admin/v1/merchant-reviewers*`) and `/webhooks/clerk/admin` to Go. Go writes `lastSeenAt` (`IAM_ADMIN_LAST_SEEN=true`), owns the permission catalog (`task admincatalog -- sync -apply`) and the super-admin bootstrap (`task superadmin`).
- Attempts: 1 (ngrok pointed at Express; fix: `task tunnel-check`, Go #25), 2 (live-check's CLI refusal text; Go #28), 3 (dual-run's CLI scenario needed the Express command the cutover deletes; Go #32). Before attempt 3 a rehearsal mode (`livecheck run -rehearse-db`, Go #29) exercised every live-check step on a clone and found two more check bugs (W3, A3). Each rollback was verified by `session-diff`.
- §8 on attempt 4, all green: live-check 25/25 through the gateway, including the real Clerk → ngrok → Go admin webhook; dual-run 12 scenarios equal (the CLI scenario retired), 0 changes; catalog dry run 0 changes; session-diff 31/31; counts unchanged (2 admins, 98 grants), 0 unprocessed admin inbox rows; cleanup 0 rows / 0 Clerk users.
- ERP click-through (owner's session, Chrome), every write served by Go and none by Express: directory counts, search and filter; create; the invite dialog's MFA notice; invite and resend (one live Clerk invitation); Department setup completed by a grant; delegation revoke; profile edit; a stale edit in a second tab → 409 with "Load latest"; role + scope as one request; activation by the real webhook; availability; suspend / reinstate (Clerk ban / unban); deactivate (Clerk user deleted, setup cancelled); reactivate. The dev database has no countries, so the test account was GLOBAL; the ERP has no screen for one's own availability (A1) or the unavailable list (A3), which live-check covers.
- Removal (same day): Express's identity routes, controllers and services, the setup lifecycle, delegation policy, reviewer availability, the admin Clerk webhook, `ClerkAdminStateService` and the admin Clerk secret/webhook/redirect env keys. Express keeps the scope rule its audit log uses (`admin/lib/scope/admins-in-scope.ts`); the guard test now has no exception.

What each slice built in the Go backend (moved from `backend/CLAUDE.md`, 2026-12-05):
- **8C** IAM core: per-realm Clerk token verification (stdlib RS256/JWKS), principal resolution with Express's exact error codes, admin scope and effective permissions, `iam.Permission`/`AnyPermission`/`SelfScoped` policies, the isolation matrix.
- **8D** the three session endpoints, assembled by IAM from read-only contributors in `merchant`, `meals`, `geography` and `customer`; switched after `task session-diff` was byte-equal.
- **8E** merchant and customer Clerk webhooks (per-realm Svix verification, the `ClerkWebhookEvent` inbox, out-of-order guard on `clerkUpdatedAt`), first-request provisioning from Clerk's Backend API, monitoring (unmatched-path error log, startup check, `iam.WebhookHealth`). Go's first writes: its inbox, plus IAM's columns of `MerchantUser` and `ConsumerAccount` under the column-disjoint exception.
- **8F-1** the eight admin identity reads from `iam/internal/realms/admin/identity`: Prisma-shaped queries (same statements, same row order), the delegation policy and setup lanes ported with Express's codes, and the JavaScript rules the bytes depend on (`localeCompare`, `parseInt`, NaN as `null`) in `jsrules.go`.

## Product state

Moved from `DailyBread/CLAUDE.md` (2026-12-05).

- Shipped: merchant onboarding/compliance/payouts, menus and meal-owned option groups, ERP meal moderation (dishes, listings, reasons, escalations), marketing heroes, cuisine catalogue, the customer market/location/discovery/storefront/meal pages (read-only), customer accounts and addresses, admin RBAC (effective permissions, single scope, delegation + recovery), and the ERP identity directory (scoped list + counts, one detail page, lifecycle dialogs, permission dialog, pending-setup queue).
- **Vocabulary:** Merchant replaced Vendor everywhere on 2026-12-02 (ADR-0001, `docs/architecture/terminology.md`); schema, permissions (`merchants:*`, role `merchant_ops`), routes (`/merchant/v1`, `/admin/v1/merchants`) and env (`CLERK_MERCHANT_*`). "vendor" survives only for third-party suppliers and "vendored" code.
- **The database schema is owned by `../backend`** (ADR-0006; PROGRESS stage 6). The dev DB was rebuilt from the Atlas migrations on 2026-12-03, and the 96 Prisma migrations were deleted.
  - Pre-cutover dumps are in `../db-backups/`.
  - The rebuilt DB holds seed data only: no cities, merchants or customers until they are entered again.
  - The seed leaves Kenya's `bankVerificationMode` as `PROVIDER`; the previous hand-entered dev data had `MANUAL`.
  - Outlet closure is derived from `temporarilyClosedUntil` (`lib/outlet/temporaryClosure.ts`); there is no `isTemporarilyClosed` column.
- ERP and merchant pages are verified by build, typecheck and component tests, **not walked in a browser** (needs a real Clerk sign-in).
- Dev data is entered by hand, not seeded beyond catalogues/permissions/geography. Nairobi's two zones do not tile the city.

### Next up (product)
1. **The `Order` model**, designed with the Payments boundary — blocks discount redemption/caps, commission, payouts, meal-plan readiness and the merchant order feed.
2. **Payments module** (separate from tax and finance): intents, attempts, capture, refunds, webhook reconciliation.
3. **Meal-plan cleanup before orders** — `MealPlan` is outlet-scoped while dishes are merchant-scoped, and `MealPlanMeal` has no day column. Fix `MealPlanMeal.meal` to `NoAction` there too.
4. **The cart, with orders and not before** — recover from commit `30facf5`.
5. **Meal-plan market read** to replace `lib/data/market/sample/`.
6. **Delivery verdict on storefront and meal pages** (backend half done).
7. Outlet logos (bounded design: `OUTLET_LOGO_PROFILE`, drop the dormant `Outlet.avatar/coverBanner/images`). Cap on "your cities".
8. RBAC follow-ups: audit-session redesign; per-permission scope compatibility.

