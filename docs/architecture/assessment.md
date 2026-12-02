# DailyBread — existing-system assessment

**Date:** 2026-12-02 · **Branch:** `ERP-admin-ownership` · **Scope:** the Turborepo as it stands before the Merchant rename (Stage 3) and stabilization (Stage 4).

Every statement is marked:
- **[V]** — verified in code, config or the dev database during this assessment.
- **[R]** — a recommendation.
- **[A]** — an assumption that has not been verified.

Counts are as of the date above. The names in §1–§9 are the pre-rename names (Vendor). §14 records what Stage 3 changed.

---

## 1. Repository structure

| Path | Kind | Notes |
|---|---|---|
| `apps/backend` | Express 5 + TS, tsup build, vitest | 399 source files, 68 test files [V]. Port 8000, routes under `/api` [V] |
| `apps/erp` | Next 16.1, Clerk 7, port 3002 | internal operations console [V] |
| `apps/vendor-dashboard` | Next 16.1, **Clerk 6**, port 3000 | merchant self-service [V] |
| `apps/customer-app` | Next **16.3.5**, Clerk 7, port 3003 | storefront; **no test suite** [V] |
| `packages/database` (`@repo/db`) | Prisma 7 + `adapter-pg` | 3,550-line schema, 79 models, 56 enums, 94 migrations, seeds, super-admin CLI [V] |
| `packages/types` | hand-written TS contracts | `domain/` `backend/` `frontend/` `enums/` `shared/`, ≈5,200 lines [V] |
| `packages/geo` | geometry | describes itself as "zero external dependencies", but declares `express` as a dependency [V] |
| `packages/ui` | CSS tokens only | [V] |
| `packages/eslint-config`, `packages/typescript-config` | tooling | [V] |
| `docker/` | `compose.dev.yaml` (Postgres 17.6 only), backend Dockerfile using `turbo prune` | `compose.prod.yaml` and `compose.staging.yaml` are **empty files** [V] |

Other findings:
- **No CI** (`.github/` absent), no git hooks, no lint-staged [V].
- The backend has **no lint script**; the three Next apps lint with `--max-warnings 0` [V].
- The root `README.md` is a copy of the `@repo/db` README, so the repository itself is undocumented [V].
- **Version drift:** Clerk 6 vs 7 and Next 16.1.0 vs 16.3.5 across the apps [V].

## 2. Current architecture

**Backend request pipeline** (`bootstrap/app.ts`) [V], in order:

1. `requestLogger` (pino-http; `req.id` is the correlation id)
2. CORS
3. helmet
4. cookie-parser
5. `/health`, `/ready`
6. `/webhooks/clerk/{admin,vendor,customer}` and `/webhooks/flutterwave`, both raw-body
7. JSON body parsing (1 MB limit)
8. `identifyCaller` (verifies any bearer token and never refuses)
9. `general` and `expensive` rate limiters
10. `/api` router
11. `errorHandler`

**Startup** (`bootstrap/startup.ts`): env validated by zod at import time, then Prisma `$connect`, then external services (R2 client, provider adapters, cron jobs), then listen, then `markReady` [V]. **Shutdown** flips readiness, stops crons, drains the audit queue and disconnects Prisma [V].

**Layering:** `routes → controllers (map + delegate) → services (logic + Prisma)`. There is no repository layer; services call `prisma` directly [V]. Pure rules live in `src/lib/**` and `modules/*/lib/**` and carry most of the unit tests [V].

**Modules** (`src/modules`) [V]:

| Module | Files / lines | What it actually holds |
|---|---|---|
| `admin` | 112 / 21.5k | **Everything the ERP calls.** IAM (users, sessions, delegation, scope, permission setup), Geography admin (country, city, region, zone, service area), Merchant admin (accounts, applications, appeals, commission, profiles, outlets, reviewers), Compliance admin (document types, compliance cases, outlet documents, inspections), Finance admin (payout review, payment methods, finance), Catalogue admin (food tags, cuisine images, vendor types, discounts), customer admin, market signals, notifications, audit, KPIs |
| `vendor` | 49 / 7.1k | merchant self-service: application, documents, outlets, profile and media, payout accounts, discounts, cities. **No `index.ts` barrel** |
| `meals` | 24 / 6.9k | dishes, listings, option groups, menus, moderation (admin and vendor routers) |
| `finance` | 53 / 6.2k | currencies, provider registry and adapters (Flutterwave, dLocal), country financial config, provider webhook events |
| `customer` | 31 / 4.9k | accounts, addresses, markets, discovery, cart pricing, visibility |
| `marketing` | 7 / 1.5k | hero promotions |
| `tax` | 6 / 0.8k | tax categories, country rates |
| `integrations` | 11 / 0.8k | Clerk webhooks (three apps) |
| `meta` | 8 / 0.2k | public countries and vendor types |

The fundamental shape is **actor-sliced** (admin / vendor / customer), not **capability-sliced**. Merchant Management, for example, is split between `admin/services/admin.vendor*.ts` and `vendor/services/*` [V].

## 3. Dependency and integration map

**Package graph** [V]:
- `backend` → `@repo/db`, `@repo/types` (228 imports), `@repo/geo`.
- `erp` → `@repo/types/admin-app` and `/enums` (159).
- `vendor-dashboard` → `@repo/types/vendor-app` (64).
- `customer-app` → `@repo/types/customer-app` (43).
- No frontend imports `@repo/db` [V].

**Cross-module imports inside the backend** [V]:
- `admin → vendor/services/*`: 16 deep imports into internals, because `vendor` has no barrel.
- `admin → meals` (5), `finance` (3), `tax`, `marketing`.
- `meals → admin/lib/{reasons,scope}` and `admin/middleware`. Together with `admin → meals`, that is a **module-level cycle**.
- `finance`, `tax` and `marketing` each import `admin/middleware` and `admin/lib/scope/resolve-country-id`. IAM utilities live inside `admin`, so every admin-facing module depends on it.
- `vendor → finance/providers/provider.errors` and `provider.capabilities`: deep imports past the finance barrel.
- `customer` imports only barrels (`meals`, `finance`, `tax`, `marketing`) ✓.

**External integrations** [V]:

| Integration | Direction | Where |
|---|---|---|
| Clerk × 4 apps (customer, vendor, courier reserved, admin) | JWT verification (JWKS per issuer), Backend API (invitations, bans, metadata), webhooks via Svix | `middleware/auth`, `lib/clerk`, `modules/integrations/clerk` |
| Cloudflare R2 (two buckets) | presigned PUT, signed GET, server-side writes | `lib/r2`, `lib/storage`, `lib/images` |
| Flutterwave | outbound adapter + inbound webhook (signature-verified, recorded idempotently) | `modules/finance/providers/flutterwave`, `finance/webhooks` |
| dLocal | outbound adapter | `modules/finance/providers/dlocal` |
| SMTP (nodemailer) | outbound email | `lib/email` |
| Logtail | log shipping | `lib/pino` |
| Storefront | backend → `POST {CUSTOMER_APP_URL}/api/revalidate` (secret + tag allowlist) | `lib/storefront`, `customer-app/app/api/revalidate` |

**Frontend → backend** [V]:
- Every app calls a single `BACKEND_API_URL` (136 references); the value includes `/api`.
- Server Components fetch directly; client mutations go through each app's `app/api/**` proxy routes.
- The customer app identifies anonymous visitors with `x-db-internal-key` + `x-db-client-ip`.

## 4. Module responsibilities vs. the target landscape

| Target capability | Today [V] | Gap |
|---|---|---|
| IAM | `admin` (users, roles, grants, scope, delegation, sessions) + `middleware/auth` + per-module token verifiers | Mixed into the ERP module; other modules import IAM through `admin/*` paths |
| Merchant Management | split: `vendor/*` (self-service) + `admin/services/admin.vendor*` and `admin.outlet*` | no barrel; admin reaches into internals |
| Catalogue | `meals` (dishes, listings, groups, menus, moderation) + `admin` food tags and cuisines | reasonably cohesive; depends on `admin/lib` |
| Geography | `admin/services/{country,city,region,zone,servicearea,deliveryzone}` + `vendor.geography` + `packages/geo` | no module of its own |
| Customer | `customer` | cohesive ✓ |
| Orders and Checkout | **absent** (stateless cart pricing only) | first item of *Next up* |
| Delivery | **absent** (radius and zone rules in `lib/delivery`) | — |
| Meal plans | schema only (`MealPlan`, `MealPlanMeal`); customer UI uses fenced sample data | — |
| Finance | `finance` + vendor payout accounts (`vendor.payout*`) + `admin.payoutReview` | payout accounts sit in the merchant module |
| Compliance and Risk | spread across `vendor.document*`, `admin.vendor.compliance*`, `admin.outletInspection`, jobs | no module of its own |
| Pricing and Promotions | `lib/pricing` (pure) + `vendor.discount*` + `admin.discount` | rules are shared ✓; ownership is split |
| Tax | `tax` | cohesive ✓ |
| Marketing | `marketing` | cohesive ✓ |
| Notifications | `VendorNotification` / `AdminNotification` writes scattered across services; email in `lib/email` | no module; acceptable for now |
| Integrations | `integrations/clerk`; provider adapters correctly live under `finance/providers` | ✓ |

## 5. Database architecture

- PostgreSQL 17.6 in Docker (`dailybread-db-1`), `localhost:5432/dailybread` [V].
- Prisma 7 with `prisma-client` generator and the `adapter-pg` driver [V].
- **Status at assessment:** all 94 migrations applied; `migrate diff` against the schema is empty [V].
- **Dev data is hand-entered and worth keeping:** 5 vendor accounts, 6 outlets, 6 meals, 6 admins, 230 grants, 536 audit rows. These are planner estimates from `pg_stat_user_tables` [V].
- **No `@map` / `@@map` anywhere.** Tables are quoted PascalCase, columns camelCase, so any non-Prisma SQL must quote every identifier [V].
- **Defaults Prisma applies in the client, not in Postgres** [V]:
  - 66 models use `@default(uuid())`, so the DB columns have no default.
  - 46 `@updatedAt` columns have no DB default and no trigger.
  - A Go writer must supply both values.
- **Constraints that exist only in hand-written SQL** (`20261006090000_admin_single_scope`) [V]:
  - `AdminUserScope_shape_check` (CHECK)
  - `AdminUserScope_one_scope_per_admin` (unique index on `adminUserId`)
- Data-carrying migrations (backfills, `UPDATE`/`INSERT`): 40 files [V]. They are historical and must never be edited.
- **Transactions:** 53 `$transaction` call sites across 22 files, all interactive or batch at the default isolation level. No `SELECT … FOR UPDATE`; concurrency is handled by conditional `updateMany` on an expected status or `updatedAt` (optimistic locks) [V]. This is sound and consistently applied in IAM and moderation; it was not audited exhaustively elsewhere [A].
- Money is integer minor units and rates are bps throughout; one `Decimal(20,4)` column exists (FX/config value) [V].

## 6. API and frontend coupling

- **Contracts are hand-maintained TypeScript in `@repo/types`** [V]. Nothing checks at runtime that a response matches its type. Express controllers return Prisma-shaped objects through presenters, and the type is a promise kept by discipline.
- **`@repo/types/enums` hand-mirrors Prisma enums** so frontends never depend on `@repo/db` [V]. No test pins the two together, so drift is silent.
- Each frontend also declares local types (ERP 26 files, vendor app 21, customer app 18) [V]. Some duplicate shared contracts [A].
- **Validation:** zod in 13 backend files (env and some modules); most controllers validate by hand, destructuring field by field (Principle 7) [V]. The `validate` middleware exists but is lightly used.
- **No OpenAPI**, no generated clients [V].
- **Why this matters for Go:** Go cannot import `@repo/types`. Once one endpoint is served by Go, its TS type is unverified on both sides.
  - **[R]** Adopt OpenAPI 3.1 as the contract, **owned by the backend**, with generated TS types (`openapi-typescript`, types only, no runtime client).
  - Introduce it per capability as capabilities move, not as a big-bang annotation of 300+ Express routes.
  - The decision and its cost are in ADR-0003.
- **Routing:** frontends know one base URL, so a path-based gateway can later split traffic between Express and Go without frontend changes [V/R].

## 7. Security and authorization

**Sound and verified** [V]:
- Four Clerk issuers, each matched exactly with `canonicalIssuer`.
- Audience asserted per chain (`requireApp`).
- `CLERK_AUTHORIZED_PARTIES` is required in production.
- The admin chain re-reads user, scope and effective permissions from Postgres on every request.
- A route-manifest test fails on any ungated admin route.
- Out-of-scope ids return 404.
- Payout identifiers are AES-GCM encrypted, with blind indexes.
- Webhook signatures are verified over the raw body.
- The error handler never leaks internals on a 500.

**Findings:**

| # | Finding | Severity | Status |
|---|---|---|---|
| S1 | **Client-supplied storage keys are not ownership-checked.** Application documents, account documents, outlet documents and payout proofs. The service stores `input.storageKey` as given, then (a) issues signed view URLs for it and (b) deletes it on replace. Anyone who learns another object's key can read it or delete it. Keys are random uuids, which limits exploitability, but this breaks the repository's own invariant (`assertOwned*Key`), which meal images and profile media do enforce [V] | Medium | Stage 4 |
| S2 | `ClerkVendorStateService.setVendorApplicationStatus` writes application status into Clerk `publicMetadata`; **no code reads it** [V]. A dead mirror of Postgres state in an external system | Low | Stage 4: remove |
| S3 | In-memory rate-limit stores are correct for one process only [V] (documented in code) | Low now | Deferred to deployment design |
| S4 | Clerk webhooks store no delivery id. Handlers are upsert or conditional updates, so a replay is harmless [V]; out-of-order delivery is not handled [A] | Low | Documented |
| S5 | Merchant identity is **one login → one merchant** (`VendorAccount.userId @unique`, `VendorUser.email @unique`); no membership or outlet-level scope for merchant staff [V] | Design gap | Decision needed (§13) |

## 8. Testing and reliability

**Baseline before any change** (all run during this assessment) [V]:
- `pnpm check-types` 5/5
- backend 1134/1134 (68 files)
- vendor-dashboard 68/68
- erp 48/48
- customer-app has no tests
- **`pnpm turbo run lint --continue` fails in all three Next apps.** There are 0 errors but 67 warnings (customer 13, vendor app 16, ERP 38) against `--max-warnings 0`. This is pre-existing.

**Smoke scripts:** 18, run against the dev DB, each building and cleaning up its own fixtures [V].

**Reliability findings:**

| # | Finding | Status |
|---|---|---|
| R1 | **Temporary outlet closures never end.** `closeOutletTemporarily` sets `isTemporarilyClosed = true` plus `temporarilyClosedUntil`. Every reader (customer visibility `SELLABLE_OUTLET_WHERE`, outlet go-live blockers, listings) checks the boolean, and the only code that clears it is `outlet-reopen.job.ts`, which is **never registered** [V]. An outlet closed "until 17:00" stays hidden until the merchant reopens it by hand. Since `reopenAt` is always required and in the future, the state is fully derivable from the timestamp (Principle 4) | Stage 4: derive, drop the boolean |
| R2 | Four `node-cron` jobs run **in every process** with no lock (document expiry, outlet compliance, compliance-case sync, ops notifications) [V]. Two backend processes, or Express plus Go later, would double-fire them | Stage 4: Postgres advisory-lock guard |
| R3 | The audit deletion cron is a registered no-op (its body is commented out); `audit-archive.job.ts` is an unwired stub [V] | Documented; the audit redesign is already deferred |
| R4 | No CI: nothing runs typecheck, tests or lint on a push [V] | Recommended; out of scope here (would add GitHub config) |
| R5 | Backend has no linter [V] | Documented |

## 9. Architectural problems and technical debt (summary)

1. Actor-sliced modules: `admin` is a 21.5k-line module holding at least seven capabilities (§2, §4).
2. IAM lives inside `admin`, so other modules import `admin/*` for scope and middleware (§3).
3. A module-level cycle `admin ↔ meals`; the `vendor` module has no barrel (§3).
4. Hand-written contracts, with no runtime or agreement check between backend responses and `@repo/types`, or between Prisma enums and the mirror (§6).
5. Stored state that should be derived (R1).
6. Unguarded owned-key inputs (S1).
7. Single-process assumptions: crons and rate limiting (R2, S3).
8. Missing CI and lint, empty deployment compose files, a mislabelled root README (§1, §8).

## 10. Proposed module boundaries [R]

The target for the **Go** backend, and the direction for Express only where a change is cheap:

| Module | Owns (tables) | Exposes |
|---|---|---|
| **IAM** | `AdminUser*`, `AdminRole*`, `AdminPermission*`, `AdminPermissionSetup`; merchant and customer identity links | authenticate → principal; `effectivePermissions`; scope predicates |
| **Merchant Management** | merchant account, profile, user, application, appeal, outlet, operating hours, merchant type | merchant/outlet eligibility (`canGoLive`, sellable-outlet predicate) |
| **Catalogue** | dishes, listings, modifier groups, menus, sections, food tags, cuisines | sellable-listing predicate, listing reads |
| **Geography** | country, city, region, zone, service area | point → zone resolution, zone capabilities |
| **Compliance** | document types and requirements, merchant/outlet documents, compliance cases, waivers, inspections | clearance assessment per merchant/outlet |
| **Finance** | currencies, providers, provider accounts, payout accounts, commission, (future) ledger | payout readiness, provider gateway |
| **Pricing & Promotions** | discounts and targeting | price a cart (pure rules already in `lib/pricing`) |
| **Tax**, **Marketing**, **Customer** | as today | as today |
| **Orders**, **Delivery**, **Meal plans**, **Notifications** | to be designed | — |

**Express: what to do and what not to** [R]:
- Do **not** restructure into this shape. Each capability is rebuilt in Go with these boundaries as it migrates.
- Cheap and worth doing (Stage 4):
  - Give the merchant module a barrel and route `admin`'s deep imports through it.
  - Keep new cross-module calls going through barrels.

## 11. Migration readiness

| Concern | State | Before a capability moves to Go |
|---|---|---|
| Frontend coupling | single base URL ✓ | path-based gateway (Stage 6) |
| Contracts | hand-written TS ✗ | OpenAPI for that capability's routes + generated TS (ADR-0003) |
| Schema ownership | Prisma ✓ | Go reads and writes, never migrates; supplies uuid + `updatedAt` (ADR-0004) |
| Hand-written constraints | 2, in one migration | Go tests must exercise them |
| Auth | per-request DB re-read ✓, four issuers | Go reimplements verification + the effective-permission definition; agreement test on real rows |
| Permission catalogue | seed data in `@repo/db` | stays in the Prisma seeds while the DB is shared |
| Crons | per-process, no lock ✗ | advisory lock (Stage 4); move each job with its capability |
| Webhooks | one owner per path | moves as a single cutover (Clerk dashboard URL change) |
| In-memory state | rate limiters | Redis or gateway-level limiting when more than one process exists |
| Storefront revalidation | backend → storefront | whichever backend owns the write sends the purge |
| Logging | pino + correlation id ✓ | Go uses the same `x-request-id` |
| Tests | strong pure-rule coverage; no CI ✗ | CI before running two backends |

## 12. Recommended stabilization (Stage 4 scope)

1. **S1:** guard all four storage-key inputs with exact-prefix ownership assertions, plus tests.
2. **R1:** derive temporary closure from `temporarilyClosedUntil > now`; drop `isTemporarilyClosed` and the dead job.
3. **R2:** wrap each cron tick in a Postgres advisory lock (no new dependency).
4. **S2:** remove the unread Clerk metadata mirror.
5. Add an agreement test pinning every `@repo/types/enums` mirror to the Prisma enum.
6. Add a merchant module barrel; route `admin`'s deep imports through it.
7. Fix `@repo/geo`'s stray `express` dependency and the mislabelled root README.
8. ADRs for terminology, the database rename, the API contract strategy, module ownership and shared-database rules.

**Deferred, with reason:**
- CI: adds GitHub configuration; worth doing first thing after Stage 4, and needs your choice of runner.
- Backend linter: a new dependency plus a sweep of 399 files.
- Redis: no second process exists.
- An OpenAPI build for all Express routes: the cost is high and the value only appears per migrated capability.
- Merchant memberships: a business-model change.

### Stage 4 outcome (2026-12-02)

| Item | Result |
|---|---|
| S1 storage keys | **Done.** `lib/r2/ownedKeys.ts`: one prefix builder is shared by the generators and `assertOwnedKey`. It guards application, account and outlet documents and payout proofs. Unit tests, plus smoke tests through the real router: foreign key → 403, traversal → 400, own key → 201 |
| R1 temporary closure | **Done in code.** `lib/outlet/temporaryClosure.ts` derives the state; a SQL agreement test pins it; `sellableOutletWhere(now, narrowing)` uses an AND list; the dead job is deleted. The migration dropping the column is **written, not applied**: it awaits approval for a destructive DB change |
| R2 cron duplication | **Done.** `jobs/singleFlight.ts` (advisory lock) wraps all four registered jobs; a smoke test proves overlap is skipped and the lock is released |
| S2 Clerk mirror | **Done.** Removed, along with its three callers |
| Enum mirror drift | **Done.** `lib/contracts/enumMirrors.ts` checks 23 mirrors at compile time; a probe confirmed it fails on drift |
| Merchant barrel | **Done.** `modules/merchant/index.ts`. All 16 deep imports from `admin` now go through it; one merchant→finance deep import moved to the finance barrel (`merchant.payoutBanks.ts` keeps its deep import of a pure error type so it stays DB-free) |
| `@repo/geo` express dependency | **Done.** Removed; the lockfile change is minimal and verified with `--frozen-lockfile` |
| Root README | **Done.** Rewritten; its unique super-admin CLI reference moved into `packages/database/README.md` |
| *Found during smoke:* merchant outlet-document audit events dropped | **Fixed.** That call used a merchant user id as `adminUserId` (FK to `AdminUser`); it now uses `SYSTEM_USER_ID` + metadata, as other merchant actions already did |
| *Found during Stage 3:* `.gitignore` `coverage` hid a source route | **Fixed.** Patterns anchored; the route file now shows as untracked and must be committed |

**Still open, with reasons:**
- **CI:** needs a runner decision.
- **Backend linter:** a new dependency plus a 399-file sweep.
- **Redis rate limiting:** one process today.
- **`@repo/geo` own `tsconfig`:** it fails (`resolveJsonModule` with classic resolution). Pre-existing and never run by Turbo; the code is typechecked through the backend.
- **The wider backend `tsconfig.json`** (tests and smoke scripts) has pre-existing type errors. `check-types` uses `tsconfig.build.json`.
- **Merchant memberships:** a product decision (ADR-0005).

## 13. Risks and unresolved decisions

1. **Merchant identity model (S5):** keep one login → one merchant, or introduce memberships (one user, several merchants, roles, outlet scope)? This changes IAM, the merchant app and onboarding. **Needs a product decision before Go's Merchant module is designed.**
2. **Clerk webhook path:** renaming the route to `/webhooks/clerk/merchant` needs the endpoint URL updated in the Clerk dashboard, or merchant sign-ups stop syncing.
3. **Merchant user identities:** a Clerk application is named for its audience; the Clerk app's *display name* in the dashboard is outside the repo.
4. **R2 object keys:** existing objects keep their `vendors/...` keys. The DB stores keys verbatim, so reads keep working; only new uploads use the new prefix.
5. A shared database means Express and Go can both write a table. ADR-0004's single-writer-per-table rule is the mitigation; it is a discipline, not something the database enforces.

## 14. Stage 3 outcome — Merchant terminology

See `docs/architecture/terminology.md` for the full inventory and the residual-occurrence log.
