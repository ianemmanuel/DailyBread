# Marketing (`modules/marketing`, `HeroPromotion`)

Module reference. Repository-wide rules are in `../CLAUDE.md`.

- **Its own module**, written by admins and read by the storefront. Customer → admin imports are forbidden. The barrel exports resolution; `marketingAdminRouter` mounts under admin v1.
- **Every promotion speaks for the platform.** Its scope (MARKET → COUNTRY → GLOBAL) says where it is seen.
  - A MARKET promotion names a Geography market (`marketplaceAreaId`). It is resolved through Geography's listed markets on write (`services/heroPromotion.markets.ts`, fails closed 503) and matched by id on read, so the public hero never calls Geography.
  - Which promotions each admin tier manages:
    - GLOBAL: any market;
    - COUNTRY: its own country's;
    - MARKET: only MARKET promotions of its own area (never COUNTRY or GLOBAL);
    - any other tier: none.
- **Ranking:** priority tier, then specificity, then newest. The SQL pre-filter must order by the same keys (it also `take`s).
  - The priority tiers are named: `STANDARD` 0 · `FEATURED` 100 · `TAKEOVER` 500 (`packages/types/src/enums/marketing.ts`). Anything above STANDARD needs an end date.
  - The evergreen default is a GLOBAL STANDARD promotion with no end date.
- **Reading is unscoped** (public copy); **writing is scoped**, so refusals are **403**. `canManage` is computed by running the write guard. The public endpoint uses its own six-field presenter (`presentPublicHeroPromotion`), whose key set is pinned by the smoke test.
- **Freshness:** a backend-driven on-demand purge (`POST /api/revalidate` on the storefront, secret + tag allowlist, fails closed) **plus** the 60 s timed revalidate, for windows that open or close with no event. Stale-while-revalidate means the first request after a purge is still old.
- Merchant-funded placement is deliberately unmodelled. It needs its own system, and a resolver that returns more than one winner.
