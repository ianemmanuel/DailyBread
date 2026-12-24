# DailyBread

Turborepo + pnpm monorepo for a multi-country, multi-merchant meal-delivery marketplace (merchants, outlets, meals, meal plans, customers, delivery). Built to add countries without adding complexity.

> Product-wide vocabulary, invariants and cross-repository rules live in the workspace file `../CLAUDE.md` (loaded automatically as an ancestor). This file holds the rules for this repository.
>
> **This file is a rulebook, not a changelog.** Status, what shipped and what is next: `docs/architecture/PROGRESS.md`. Deliberately deferred work: `docs/architecture/deferred.md`. Decisions: `docs/architecture/adr/`. When you finish work, update the rules here and the status there — never append a diary entry.
>
> **Module references** live in `docs/<module>.md`: `docs/iam.md` (admin identity contract, ERP `/identity`), `docs/geography.md` (Express and app consumers, customer location and markets), `docs/meals.md` (meal moderation), `docs/marketing.md` (hero promotions). Read the module's file before working in it; module-specific detail goes there, not here.

## Layout

| Path | What |
|---|---|
| `apps/backend` | Express + TypeScript API, Prisma, Postgres. **The authority for everything** |
| `apps/erp` | Next.js internal ERP (package `erp`, port 3002, Clerk). Was `apps/admin-dashboard` |
| `apps/merchant-dashboard` | Next.js merchant app (port 3000, Clerk) |
| `apps/customer-app` | Next.js storefront (port 3003, Clerk) |
| `packages/database` | Prisma client (hand-maintained `schema.prisma`), seeds (`@repo/db`; the admin permission catalog, system user and super-admin bootstrap are the Go backend's). The schema is **owned by `../backend`** (Atlas, ADR-0006); there are no Prisma migrations |
| `packages/types` | `domain/` · `backend/` (Express-dependent — never import in a frontend) · `frontend/` · `enums/`. Entry points `@repo/types/backend`, `/admin-app` (the ERP's; name kept to avoid a repo-wide import churn), `/merchant-app`, `/customer-app`, `/enums` |
| `packages/ui` | **Styles only** — design tokens + semantic mapping. No components, no TS, no build |

**Naming:** the internal application is the **ERP** in code, UI copy and docs. Backend routes and permission keys keep the `admin` vocabulary (`/admin/v1/...`, `admin_users:*`, `AdminUser`) — that names the *actor*, not the app.

## Verify

- pnpm is pinned to `pnpm@9.0.0` (`packageManager`). If the global pnpm is newer, run `corepack pnpm …`, because pnpm 10 skips dependency build scripts (Prisma engines, sharp, esbuild). After moving the workspace folder, `corepack pnpm install --frozen-lockfile --config.confirmModulesPurge=false` re-links `node_modules`, whose links are absolute paths.
- `pnpm check-types` — 5/5 tasks.
- `npx vitest run` in `apps/backend` (1053), `apps/merchant-dashboard` (118), `apps/erp` (151). jsdom tests opt in per file with `// @vitest-environment jsdom`; React tests use `react-dom/client` + `act` (helpers in `apps/erp/test/dom.tsx`), no testing-library.
- `pnpm turbo run lint --continue` fails today on 56 pre-existing warnings (`--max-warnings 0`; customer 13, merchant 12, ERP 31) — a change must not add any.
- Prisma enums mirrored in `@repo/types/enums` are pinned at compile time by `apps/backend/src/lib/contracts/enumMirrors.ts`; a new mirror gets a line there.
- Smoke scripts against the dev DB: `pnpm dlx tsx --env-file=.env scripts/smoke/<name>.ts` in `apps/backend`. Each builds its own fixtures (never borrows hand-entered rows: the dev DB is rebuilt from seeds), sweeps strays first, cleans up after. A `DATABASE_URL` set in the shell beats `.env`.
- **Schema changes are not made in this repository** (ADR-0006; the workspace `../CLAUDE.md` has the rules and the dev database). `schema.prisma` is hand-maintained: comments kept, ids `@default(dbgenerated("(gen_random_uuid())::text"))`, `updatedAt` `@default(now()) @updatedAt`. After any schema change: `pnpm db:check` exits 0 (read-only; ignores partial indexes and CHECKs), then `prisma generate` and `pnpm check-types`.
- **Paired PRs.** A schema change is a Go backend migration PR plus a PR here, each linking the other. **The Go PR merges first**; then re-run this PR's CI (it builds its database from Go `main`) and merge. CI also runs nightly, on demand and on `repository_dispatch: go-schema-changed`, so an unpaired schema change turns `main` red within minutes.
- **Never `next build` over a running `next dev`** — they share `.next`; the dev server then 404s every route. Check the port (`netstat -ano | grep LISTENING | grep :3002`); if busy, verify with `tsc` only. Fix a broken dev server: stop it, `rm -rf apps/<app>/.next`, restart. Stopping `pnpm dev` can leave the `next` child holding the port — kill by port.

---

## Non-negotiable principles

1. **The backend is the source of truth.** Clients display what the server returned; they never re-derive a computed answer or compute one the server later depends on. Client validation informs early, never decides. A client-side mirror (for responsiveness) says in a comment that it is a preview and names the authoritative path.
2. **Money is integer minor units**, columns named `...Minor`. Scale comes from `Currency.minorUnitDigits` — never assume 2 (UGX/JPY 0, KWD 3). `lib/format/money.ts` is the only place minor units become a decimal.
3. **Rates are integer basis points** (`1600` = 16%): `rateBps`, `commissionRateBps`, `percentBps`.
4. **Derive, don't store.** If every input is on the row or the clock, there is no second column (`deriveDiscountState`, `payoutReviewState`, `isGroupRequired`, …). When a derived state must be filtered in SQL, transcribe it clause by clause and guard it with an agreement test (`lib/pricing/discount-state-filter.ts`).
5. **Modules own their tables.** Cross-module access goes through a module's `index.ts` barrel, which exports **resolution only**. **The merchant module never imports admin**; the customer module imports no sibling except barrels. Shared pure rules live in `lib/`, imported by both — never copied.
6. **Opaque ids 404, never 403.** Out of scope, suspended, unpublished, someone else's — indistinguishable from missing. (Exception: public content such as hero promotions, where nothing is secret.)
7. **Controllers destructure the body field by field, never spread** — a spread lets a client set `isPublished`, `adminStatus`, funding fields.
8. **Pure rules with unit tests before any Prisma** (`lib/pricing/*`, `lib/delivery/radius.ts`, `lib/time/*`, `admin/lib/scope/admins-in-scope.ts`, …).
9. **Moderation flags detect and surface; they never refuse a save.** Flagged content is hidden from customers; the merchant-facing word is **"send back for revision"**, never "reject". The next edit re-screens and re-queues.
10. **A ceiling only enforced on the way in is not a ceiling.** Re-clamp on read (`effectiveRadiusMeters`, `MAX_DISCOUNT_BPS`, `SELLABLE_MENU_ITEM_WHERE`).
11. **Never invent numbers for the people they describe.** Mock figures are acceptable in the internal ERP only; merchants and customers see "this appears once orders are live".

## Recurring bug classes — check every time

1. **A new or renamed request-body field silently dropped.** Mappers are untyped. Bitten by `taxCategoryId`, `proofDocument`, `deliveryRadius`, `newRateBps`, and a `?category=` filter read as `?adminStatus=`. Add new fields to the controller deliberately and route a body through the real controller in a smoke test.
2. **Two identical keys in one Prisma `where`** — the second overwrites the first; a scope filter vanishes. Collect narrowings into an `AND` list.
3. **An unreachable "All" tab** — an absent param re-applies the default. Emit `?status=all`.
4. **`.catch(() => null)` making a failure look like empty.** Every list distinguishes *failed* / *empty here* / *empty everywhere*; a failed optional read is shown as unavailable, not absent.
5. **RSC boundary:** only JSON-serializable props reach client components. Icons and formatters cross as *names*.
6. **Prisma rejects `null` in a compound-unique input**, and Postgres treats NULLs as distinct — use `deleteMany` + `createMany` in a transaction.
7. **`P2002` has two shapes** under Prisma 7 + `adapter-pg` — always use `errors/prismaUnique.ts`.
8. **Wall-clock reads use the subject's timezone.** `"HH:mm"` columns are outlet-local; `lib/time/localClock.ts` is the only clock reader; an outlet's timezone is its MarketplaceArea's, as Geography's point policy places it (`outletClocks.service.ts`). A City has no timezone.
9. **Tailwind v4:** every app needs `@custom-variant dark (...)` or vendored `dark:` utilities fire for dark-OS users; `@apply` takes only real utilities (declare shared classes with `@utility`); raw `<button>`s need `cursor-pointer`.
10. **A feature is unreachable until its permission is in the catalog** — permissions live in the Go backend's catalog (`../backend/internal/modules/iam/internal/realms/admin/catalog`); add the key there first, then `task admincatalog -- sync -apply` (it also grants new keys to every super admin). CI fails if an `AdminPermissions` key is not an active catalog key.
11. **Compiler emit must never land next to sources.** Any compiling package needs an explicit `outDir`; `.gitignore` blocks `packages/*/src/**/*.js`. Backend vitest resolves `.ts` before `.js` as a guard.
12. **Client-only state that changes the TREE SHAPE is a hydration bug.** If a persisted preference changes *which components render* (e.g. a collapsed sidebar mounting Radix Popovers), it must travel as a **cookie** so the server renders it; `localStorage` may only carry CSS-level preferences.
13. **Stale `.next/dev/types`** produces syntax errors in files you did not write: `rm -rf .next && next typegen`.
14. **`revalidateTag(tag, "default")` only marks STALE in Next 16.** Route Handlers must `expireTags(...)` (`lib/cache/expire.ts`) so the next render is fresh; `updateTag` throws outside Server Actions.
15. **Clerk issuer is matched by exact string.** `canonicalIssuer()` in `env.ts` strips trailing slashes at parse time. A webhook working proves nothing about the issuer.
16. **Double-encoded cookies** — Next's cookie setters already percent-encode; serialise plain JSON. `readJson` accepts both forms.
17. **A fast machine clock breaks Clerk sign-in with a blank page** (tokens live ~60 s). Tell: `Clock skew detected … JWT is expired` in `.next/dev/logs/next-development.log`. Fix the clock (`w32tm /resync /force`), never `clockSkewInMs`.
18. **A Radix Sheet/Dialog inside a `<form>` submits that form** (React bubbles along the React tree). Render sheets that hold their own form outside the parent form and `stopPropagation()` in their submit.
19. **A bare 401 "Unauthorized" has several causes** — every verifier logs a classified `Token verification failed` (`expired` + `secondsPastExp`, `bad_signature`, `untrusted_issuer`, …). Open: a merchant 401 right after creating a meal; do not change verification until a log line shows `expired` with `secondsPastExp ≤ 5`.
20. **Smoke helpers that mirror middleware must track it.** `loadAdminUser` selects `marketplaceArea {countryId, authorizedAt, retiredAt}` (a draft or retired market fails closed); a smoke `scopeOf` helper that omitted it would silently derive an invalid MARKET scope.
21. **`next build` caches fetches in `.next/cache`** — `rm -rf .next/cache` before trusting prerendered output after a data-shape change.
22. **A bare `.gitignore` name matches source directories too.** `coverage` silently ignored `apps/merchant-dashboard/app/api/cities/[cityId]/coverage/route.ts`, which was never committed. Anchor artifact patterns (`/coverage/`, `apps/*/coverage/`).
23. **`AuditLog.adminUserId` references `AdminUser`.** A merchant or customer self-service action audits as `SYSTEM_USER_ID` with the actor in `metadata`; any other id violates the FK and the fire-and-forget logger drops the event ("Audit log write failed").

---

## Identity, authentication and RBAC

**Clerk establishes identity; Postgres decides authority.** Four Clerk applications (customer · merchant · courier (reserved) · admin), each with its own issuer, JWKS and webhook secret. `verifyClerkJwt` matches `iss` against the four and every middleware asserts the audience, so a token from one app is useless on another's routes. Identity columns are `externalAuthId` (named for the role, not the vendor; code calling Clerk's API still says `clerkUserId`). Webhooks arrive at `/webhooks/clerk/{admin,merchant,customer}` through the local gateway (ngrok → `:8080`) — each path is registered in that Clerk app's dashboard. **Which backend serves which route is the gateway's `../backend/deploy/local/Caddyfile`** (status in `PROGRESS.md`). All Clerk webhooks, first-request provisioning, every admin identity write, reviewer availability (`/admin/v1/users*`, `/admin/v1/merchant-reviewers*`) and `lastSeenAt` are the Go backend's. A deleted principal is never revived: a re-sign-up is a new `MerchantUser`/`ConsumerAccount` (emails are unique among live rows only, partial `*_email_active_key`). Application state lives only in Postgres; nothing is mirrored into Clerk metadata. `CLERK_AUTHORIZED_PARTIES` is required in production. Admin activation (`user.created` binding an invited row by email) requires a **Clerk-verified primary email**; anything else is refused like an unauthorized signup (Clerk user deleted, security audit).

### Admin RBAC model

**ONE ADMIN → ONE ROLE → explicit GRANTS → ONE SCOPE.**
- **Role** (`AdminUser.roleId`) is a **ceiling**: its pool (`AdminRolePermission`) is what *may* be granted, never an automatic grant. Roles: `super_admin` (CLI only, GLOBAL, never assignable or targetable in the ERP), `identity_admin` (GLOBAL|COUNTRY), `operations_admin`, `finance`, `merchant_ops`, `customer_care`, `courier_ops` (any tier). `ROLE_SCOPE_RULES` decides tiers; an unknown role is refused.
- **Scope** is exactly one `AdminUserScope` row: GLOBAL, one country, or one **market** (a Geography `MarketplaceArea`, Go ADR-0002 §7). Never a union, and a City is never a scope. The DB enforces it (partial unique index on `adminUserId` — keep it partial so `migrate diff` ignores it — a shape CHECK, and the composite FK `(marketplaceAreaId, countryId)` → `MarketplaceArea(id, countryId)`, so a MARKET row's country is its area's). `deriveScopeContext` (`lib/permissions/single-scope.ts`) fails CLOSED on zero/several/malformed rows and on the retired CITY value.
- **Effective permissions** — `src/lib/permissions/effective.ts` is the ONE definition: active grants ∩ the role's CURRENT pool ∩ active definitions, and nothing unless the account is active with a valid role/scope pair; a MARKET scope also needs its area authorized and not retired (`SCOPE_MARKET_INACTIVE`, re-checked every request from the minimal area facts Express may read; grants are kept). An invalid scope is reported (`scope.valid`/`invalidReason`), not treated as "zero grants".
- **Chain:** `verifyAdminToken → loadAdminUser → checkIsActive → buildScopeContext → loadPermissions`, re-read from Postgres on every request — no session to revoke, nothing read from the JWT. Mounted once by `adminRouter.use(...adminAuthChain)`; every module router inherits it.
- **`AdminScopeContext`** = `isGlobal`/`countryIds`/`marketplaceAreaIds`/`marketCountryId`/**`tier`** (`GLOBAL`·`COUNTRY`·`MARKET`·`NONE`). A MARKET admin's `countryIds` is **empty**: `marketCountryId` is a label for reading its own country's configuration, never access. Every rule names the tiers it allows (`isCountryWide` is an allowlist: GLOBAL/COUNTRY; an undefined tier is a hand-built country context — jobs, tests); anything else gets nothing. **MARKET never behaves as COUNTRY.**
- **MARKET access is point-based.** A MARKET admin reaches only records with a point Geography places in its area: outlets and what hangs off them (listings, dishes sold there, escalations, menus), resolved per request through the point policy **before paging and counting** (`MarketReach`, `meals/services/marketReach.ts`, `lib/geography/marketScope.ts`; unavailable is 503 `GEOGRAPHY_UNAVAILABLE`). Records with no point (merchant accounts, applications, compliance cases, appeals, payout accounts, country catalogs and configuration) give MARKET nothing and never widen through a country id.
- **Queries that SELECT admins by capability** (recipients, escalation targets, reassignment) use `effectivelyHoldsWhere(key)` — never raw `permissions: { some }` or pool membership. It sets several keys; combine with `AND`.
- **Route manifest** (`admin/routes/v1/route-manifest.test.ts` + snapshot) walks the real routers and fails on any route without a `requirePermission`/`requireAnyPermission` gate (five documented self-scoped routes excepted) or any non-route layer it cannot see behind. A changed requirement changes the snapshot — review that diff. It proves gates, not resource scope.
- **Never add a role-name check to resource authorization.** Roles constrain assignment; effective permissions + scope decide access. (`requireIdentityAccess` was deleted for this reason.)

### Admin identity and delegation (the Go backend's)

Admin identity (`/admin/v1/users*`, `/admin/v1/merchant-reviewers*`, the admin Clerk webhook, the super-admin bootstrap) is served by the Go backend. Express has **no** admin identity code and writes none of the identity tables or the catalog (`admin-identity-writes.guard.test.ts`); it keeps only `admin/lib/scope/admins-in-scope.ts` for its audit log. There is **no administrator hierarchy beyond scope containment**; never yourself, never a super_admin; a role or scope change clears every grant; reads and writes share one geographic rule (`targetInScope` / `adminsInScopeWhere`, out of scope 404). The full delegation policy and the ERP `/identity` contract: **`docs/iam.md`** — change those rules in Go.

### Other admin rules

- **Review workflows come in two strengths.** Full claim/escalate/reassign (applications, compliance cases and appeals, in the Go backend; payout accounts here: `admin.payoutReview.service.ts`) where concurrent action has consequences; plain approve/send-back (outlets, profiles, meals) elsewhere.
- **Every mutation audits** via `auditService.log` (`entity.verb`, append-only, fire-and-forget; `drainAuditQueue` and `log` share `audit.queue.ts`). Authorization changes write their audit row inside the transaction. An audit redesign is a separate, planned session.
- **Catalog pattern** (`MerchantType`, `Cuisine`, `DietaryTag`, `PaymentMethod`, `TaxCategory`): global catalog + per-country enablement. Catalog writes need GLOBAL; enablement needs country scope. No delete — withdraw by status. Open hole: `assign/removeMerchantTypeToCountry` lack the `tier` gate.
- **Action reasons** (`AdminActionReason`, ERP `/meals/reasons`): `description` is the merchant-facing text; `appliesTo` holds canonical audit verbs mapped to their governing permission (`admin/lib/reasons/reason-actions.ts`); authoring needs `settings:action_reasons:write` AND every governing key. Codes are system-generated and never edited; a country row overlays the global row with the same code. `OTHER` is reserved (COUNTRY/GLOBAL only, explanation ≥ `OTHER_MIN_LENGTH`).
- **Customer moderation** is the ERP's: `suspendCustomer`/`reinstateCustomer` write Postgres **conditionally on the status they read** (`409 STATUS_CHANGED`; the Go webhook may mark the account DELETED meanwhile), then ban/unban at Clerk (best-effort, reported as `sessionsRevoked`). A ban applied in Clerk's dashboard is **not** mirrored back (Go ADR-0002 §3.2c). No geographic gate — customers are not country-scoped. `fullName`/`phone` come from Clerk only at account creation; afterwards `PATCH /me` owns them.

---

## Backend conventions

- `routes/v1/*.routes.ts` → `controllers/*.controller.ts` (map + delegate only) → `services/*.service.ts` (logic; take scope per call).
- **Geography decisions come only from the Go backend** (Go ADR-0003 §5, §13): Express asks through `lib/geography/client.ts` and nothing else. It and `lib/outlets` share the one Express → Go internal call, `lib/go/internal.ts` (`GO_INTERNAL_URL`, never the gateway; `INTERNAL_API_SECRET` in `X-Internal-Secret`, the same value as Go's, never `INTERNAL_PROXY_SECRET`). It **fails closed**: every failure is a `GeographyUnavailableError`, which a caller turns into a refusal or an "unavailable" state, never into "allowed" (on a route, 503 `GEOGRAPHY_UNAVAILABLE`). Never re-implement a geography rule, cache a decision or retry in Express; the ERP shows the server's answer as-is. No customer path reads a City; the legacy City/Zone model and `@repo/geo` are gone. Which paths ask what: `docs/geography.md`.
- **Rate limiting keys on a verified identity first, an address second** (`config/rateLimit.ts`): `identifyCaller` verifies any bearer token (never refuses) → `general` (user 600 · anonymous IP 300 · trusted cache fill 3000 / 15 min) → `expensive` (presigns, CSV, image writes: 60). Each limiter mounted once. The customer app's anonymous calls name the visitor via `x-db-internal-key` (`INTERNAL_PROXY_SECRET` = `BACKEND_INTERNAL_KEY`) + `x-db-client-ip`. In-memory stores are correct only for ONE backend process — two processes need Redis. Before production: `CLERK_AUTHORIZED_PARTIES`, the proxy secret pair, `CLIENT_IP_HEADER`, `TRUST_PROXY` if fronted.

### Storage — two buckets, and the split is a security boundary

R2 grants public access per BUCKET, so a public path in the private bucket would publish every payout proof and ID document.

| Bucket | Env | Holds |
|---|---|---|
| private | `R2_BUCKET_NAME` | documents, payout proofs, **every original an admin or merchant uploads**. Leaves only as a short-lived signed URL |
| public | `R2_PUBLIC_*` | derivatives **this server produced** (marketing, cuisine tiles, menu-photo WebP masters, menu logos), uuid-named, `immutable` |

- Nothing a user uploaded is served byte for byte. **Re-encoding is the sanitiser** (`lib/images/transform.ts`): strips EXIF/GPS, kills polyglots; the decoded format is the truth; `limitInputPixels` guards decompression bombs; never SVG. `lib/images/publicImage.ts` is the shared upload→sanitise→publish pipeline; callers pass only prefixes and crop.
- `lib/storage/publicMedia.storage.ts` is the only public writer; `publicUrl()` the only place a key becomes a URL. **The DB stores keys, never URLs** (keeps the provider swappable).
- Upload flow everywhere: presign → XHR `PUT` → submit the `storageKey`. Private keys are named `...Key` and become signed URLs at one exit per domain. Every key carries its owner id, and `assertOwned*Key` checks the exact prefix (no traversal, no `merchant-1` vs `merchant-1-extra` collision). Merchant documents and payout proofs build the prefix once in `lib/r2/ownedKeys.ts`, shared by the generator and the submit-side `assertOwnedKey` — a submitted key that was not presigned for that owner and folder is `403 FORBIDDEN`. Filenames are uuids; public keys are never reused (no CDN purge needed).
- Env traps guarded at boot in `env.ts`: `R2_PUBLIC_ENDPOINT` is the account endpoint with no bucket path; `R2_PUBLIC_CDN_URL` is the serving origin, never the S3 API URL. `NEXT_PUBLIC_MEDIA_HOST` (hostname only) must be set in the ERP and customer app, read at boot. `r2.dev` is the dev origin only. Private bucket lifecycle rule: `meal-uploads/` deleted after 2 days (staging).
- Payout identifiers: AES-256-GCM at rest + keyed-HMAC blind indexes; the presenters in `merchant.payoutPresentation.ts` are the only exit, each an allowlist (`presentPayoutAccount()` is the merchant's: no risk signal, failure code or reviewer; a new column reaches nobody until it is named there); an admin's free-text payout reason goes to the row and the audit log, never the application log; `decryptPayoutIdentifiers` is reachable from no route.
- Processing is synchronous (no queue in the project). Add one when volume demands it.
- **Scheduled jobs are single-flight.** Every `node-cron` tick runs inside `runSingleFlight(name, …)` (`jobs/singleFlight.ts`): a transaction-scoped advisory lock on `hashtext('job:<name>')`, so two processes — or Express and Go during a cutover — never both run a tick. The helper never throws.

---

## Domain

- **Merchant** — country-scoped (`MerchantAccount.countryId` fixed at approval). People belong to it through `MerchantMember` (role, all outlets or some). Access (not banned) → authoring (account ACTIVE: profile, outlets, payout, documents, menu, offers) → selling, as soon as one of its outlets may trade. The Go backend decides that (`../backend/docs/merchant/PLAN.md`, Part 4); there is no publish or go-live step. **A verified payout account is needed to be paid, not to sell.** Finance owns its verification, payout eligibility and payouts; a country's readiness policy may ask an admin to look at it, or require it where a named law does.
- **Geography** is the Go backend's (Go ADR-0003): `Country` → `MarketplaceArea` (the market: slug, timezone, boundary) → `OperationalZone` (capabilities), plus `GeographicRestriction`s. A `City` is only a locality (name, map centre, status) and grants nothing. `publicName` is the only area or zone name customers or merchants see; `name` is operations vocabulary.
- **Outlet** — the Go backend's: lifecycle, clearance, review, hours and whether it trades. Express asks (`lib/outlets`) and never derives it; `Outlet.adminStatus` is inert. `deliveryRadius` is the merchant's reach (`lib/delivery/radius.ts`); Geography's delivery policy is the platform's permission; both required.
- **Menu** — `MenuItem` (the **dish**, merchant-level) → `Meal` (a **listing**: one dish at one outlet; `priceMinorOverride`, `isAvailable`). `MenuSection` merchant-owned, ordered by `position`. `ModifierGroup`/`ModifierOption` are one primitive for variants and add-ons; **a group belongs to one dish**, written only inside the dish's save (`modifierGroups: [...]`; absent = untouched, `[]` = clear); reuse is a copy; `prepareDishGroups` 404s foreign ids. Option selection rules are enforced server-side in `validateSelection` (`lib/pricing/line.ts`); nothing is pre-selected. `portionSize` is descriptive, screened text.
- **Menus** (`Menu`, `MenuMeal`) — an outlet's named selection of Meals it already sells; FKs include `outletId` so the DB refuses cross-outlet rows. ERP read-only; no customer read yet.
- **Pricing order:** `base + option deltas` → `− discount` → `± tax` → **commission on the discounted amount**.
- **Tax** — own module. `TaxCategory` × `CountryTaxRate` (`rateBps`, one `isStandard`) + `CountryTaxConfig`. An unrated category falls back to the standard rate, **never zero**.
- **Finance** — provider-agnostic: `PaymentProvider` → `CountryProviderAccount` → routed per capability by `resolveProviderGateway`. **No fallback, ever**; cross-country routing structurally impossible. `bankVerificationMode` `PROVIDER` | `MANUAL` (Kenya MANUAL).
- **Discounts** — merchant-funded; `PERCENTAGE_OFF_ITEMS` | `AMOUNT_OFF_ORDER`; state derived; explicit targeting flags; **offers never stack**; caps recorded, not enforced (no orders yet). Customer copy says **"Offers"**.
- **Customer** — cart is stateless (client holds ids, server prices every call via `POST /cart/price`). `customer.visibility.ts` defines what a customer may see. Two chains: `customerAuthChain` (required) and `attachCustomerContext` (optional, never rejects). Verified token with no row → **503 `CUSTOMER_ACCOUNT_PENDING`**.

- **Meal moderation** (`modules/meals`, ERP `/meals`) and **Marketing** (`modules/marketing`, `HeroPromotion`): `docs/meals.md`, `docs/marketing.md`.

---

## Frontend conventions (all apps)

- Server Components fetch via the app's `adminFetch` / `backendFetch` / `publicFetch`; client mutations go through `app/api/**` route handlers that proxy (`proxyToBackend`). The Clerk token never reaches client JS. **A proxy forwards the query string**, and pickers send an explicit `pageSize`.
- **Server Components by default**; `"use client"` only at interactive leaves. Pages are short and compose components. Fetch initial data on the server; client fetching only for interaction.
- **shadcn components are per-app** (`components/ui/*`, own `cn()`, own Radix deps). Never add `@repo/ui/components/*` back. Add a primitive with shadcn inside the app that needs it.
- **Action colour is a Button variant, never a className.** ERP house style is a tint: `default` (one primary action), `warning` (reversible and consequential — suspend), `success` (restores — reinstate, publish), `destructive` (cannot be undone — kept rare). The `solid-*` variants (white text; shades chosen to clear 4.5:1) are for the few actions that must stand out — account lifecycle and the Assign/Manage permissions button (`solid-info`) on the identity details page — and `neutral` (solid slate) is for back navigation. User-facing copy never says "recovery" (it reads as restoring something lost): the mode is **Department setup**, the queue lane **Other departments**; the code, route and permission key keep `recovery`.
- **Back navigation is always `<BackButton href>`** (`components/shared/BackButton.tsx`); never hand-roll an arrow link.
- `AlertDialog` for confirmations, `Dialog` for larger editors, `Sheet` for forms; a dialog never claims success before the backend confirms.
- `TableFilterBar` (extend via `extraFilters`; named `category*` props write `?category=`), `TablePagination` (rebuild the whole query string), `SearchableSelect`, `EmptyState`. Link-based SSR pagination.
- Sidebar nav is permission-gated — links vanish rather than 403. A button is named for what its destination does.
- **Client components and `Intl`:** a price or date rendered on first paint arrives pre-formatted from the server, or uses a fixed locale (`lib/identity/format.ts`).
- Mapbox is ~1.8 MB: always `next/dynamic`, `ssr: false`.
- Images: `formats: ["image/avif", "image/webp"]`; store a JPEG/WebP master, let `next/image` derive sizes.
- `next dev` (Next 16) writes `AGENTS.md` / a one-line `CLAUDE.md` into each app; they are framework notes, not project rules.

### ERP specifics

- Neutral, dense, operational; light-only. Pages call `getAdminSession()` (`lib/auth/session.ts`) and gate on its permission keys only for navigation; **per-record actions come from server `capabilities`**.
- **Create actions come from the server too.** A list returns `canCreate`, the create rule itself, and the "New …" action shows only when it is true — holding a write key is not enough (e.g. the Geography lists, `docs/geography.md`). A MARKET scope is labelled by the session's `scope.market.name`, never by its area id.
- Marketing routes: `/marketing/[id]` read-only, `/marketing/[id]/edit` the form. Cuisines: pages (`/food-tags/cuisines/[slug]`, `/edit`); dietary tags: Sheet.

### Merchant dashboard specifics

- Sticky navbar inside `SidebarInset`; column `overflow-x-clip` (not hidden). Sidebar collapse is the `db-merchant-sidebar-collapsed` **cookie**; widths from `SIDEBAR_WIDTH`. `BrandMark` is the one place the brand is drawn. Placeholder nav links (Dashboard, Orders, Subscriptions, Meal plans) are deliberate — `nav-links.test.ts` pins them.
- Every menu/outlet write **expires** its cache tags; readiness writes `router.refresh()`.

### Customer app specifics

- **Fetch placement:** Server Component render → `lib/data/*` (direct `backendFetch` + `revalidate`/`tags`); client component → `app/api/**`; static copy → `constants/**`. A Server Component never fetches this app's own route handler.
- `lib/api/server.ts` attaches a token when one exists and never errors without one. Anything carrying a token is `no-store`; only explicitly `anonymous` reads use ISR.
- **Static pages stay static.** `/`, `/about`, `/city`, `/cuisines` are `○`. Nothing in the root layout may read `cookies()`/`headers()`/`auth()` — it would make every route dynamic. `Navbar` is a client component so `<Show>` reads the session in the browser; `ClerkProvider` is not given `dynamic`. Verify with build output.
- Reads return a **state** (`no-location` / `ok` / `error`), never a bare throw or empty array.
- Theme: own provider (`components/themes/theme-provider.tsx`) with `<ThemeScript />` in the server layout; **do not add `next-themes` back**. Clerk uses its official shadcn theme; retune Clerk through tokens in `globals.css`.
- Auth is route-based (`/sign-in/[[...sign-in]]`, `/sign-up/[[...sign-up]]`); `fallbackRedirectUrl="/continue"`, never `forceRedirectUrl`. `proxy.ts` lists **protected** routes (`/account…`). No `<UserButton>` inside the mobile sheet.
- **Customer copy:** "Places", not outlets/kitchens/restaurants; "Offers", not discounts; the outlet name leads and the merchant is a byline (`lib/format/outlet.ts`); zones by `publicName`.
- `/meals/[mealId]` has **no `loading.tsx`** on purpose (a loading boundary pins the status at 200; a missing meal must 404).

### Location and markets (customer)

- **Market ≠ point.** A market (a Geography MarketplaceArea, URL `/city/[slug]`) drives merchandising; only a **point** (lat/lng) drives a feed, fee, ETA or order, and Geography places it — the app never derives one. **Never substitute `City.latitude/longitude` for a missing point.** No customer sees an area's capabilities, status or polygon, or a restriction's reason (only `LOCATION_RESTRICTED`). The full rules (delivery choice cookie, `ConsumerMarket`, saved addresses, city inventory, sample meal plans): `docs/geography.md`.

---

## Design system

- `@repo/ui` = `styles/tokens.css` (raw primitives, brand ramp, status colours, radii, shadows) + `styles/base.css` (semantic tokens). Each app's `globals.css` overrides semantic tokens for its personality and re-exports into Tailwind via `@theme`. The radius scale must live in `@theme inline`.
- **Always use mapped utilities** (`text-muted-foreground`), never `text-[var(--…)]`.
- Customer storefront: palette **sampled** from `public/design-reference/dark-theme.jpg` (cool blue-grey neutrals, one orange `#fd9a4c` in both themes; light theme is the mirror); structure from `design.png`. Playfair Display for display headings, Inter for everything else. Deliberate contrast choices — do not "correct": `--primary-foreground` is near-black; `--ring` is a deeper orange in light mode; `--muted-foreground` is tuned against `--surface-subtle`; `--color-input` maps to `--input-border`.
- Brand: the app name is the logo (customer and merchant apps, rendered WebP wordmarks); the ERP keeps its own mark.

---

## Secrets

- **No secret-shaped literals in code, tests, docs or `.env.example`.** Nothing that looks like a key (`whsec_…`, `sk_…`, `pk_…`, long base64/hex, a 32-byte string named `*secret*`/`*key*`) is written as a literal. Tests build fake secrets at run time (e.g. `"whsec_" + base64(bytes.Repeat(…))`); `.env.example` holds empty values or obvious placeholders such as `sk_test_xxx`.
- Real values live only in gitignored `.env` files. Never copy one into a commit, log, PR or chat; compare secrets by hash or length/prefix only.
- CI runs gitleaks (`.gitleaks.toml`, pinned and checksum-verified in `.github/workflows/ci.yml`) over the tree and the new commits, and fails on a hit. Its allowlist is only for published test vectors that cannot be built at run time, each documented with its source. A real secret that reached git is rotated first; removing it from the code does not un-leak it.

## Working agreement

- Recon before building; preserve unrelated working-tree changes; never commit or push unless asked.
- Push back when a request is wrong, and say why. Copy Uber Eats / DoorDash / Bolt Food where a convention exists — meal plans are genuinely ours. Ask only when two readings produce materially different work; otherwise decide, state the assumption, proceed.
- **A feature is not done because it typechecks.** Every pass ends with typecheck, the vitest suites, and a smoke test against the dev DB that exercises every new Prisma query and cleans up after itself. Assert on the *reason* a thing failed (its code), not merely that it failed.
- Comments explain non-obvious decisions and security invariants only. Small modules, clear names, no giant components or service functions. No new dependency without a demonstrated need.
