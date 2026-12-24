# Meal moderation (`modules/meals`, ERP `/meals`; API `/admin/v1/merchants/meals`)

Module reference. Repository-wide rules (moderation flags never refuse a save, reason-backed actions, scope tiers) are in `../CLAUDE.md`.

- In the ERP a `MenuItem` is a **Dish** and a `Meal` is a **Listing**.
- **Keys:**
  - `merchants:meals:read`;
  - `:moderate`: content verdicts, hide/unhide, escalate;
  - `:enforce`: suspend/reinstate/ban/unban.

  Each listing action is its own route with its own gate.
- **Scope decides what may be targeted; the target decides the blast radius.**
  - Dish actions change the dish at every outlet in the country, so they need the GLOBAL/COUNTRY tier (`assertDishWideAuthority`, `canActDishWide` returned).
  - A MARKET admin reads only dishes sold at outlets placed in its market, and acts on listings (`listingScopeWhere(scope, reach)`).
- **Every consequential action is reason-backed:** `reasonCode`, `merchantMessage` only for OTHER, and `internalNote` (audit-only). The free-text `reason` is refused. Audit metadata is a structured snapshot.
  - A MARKET admin with no fitting reason escalates (`MealEscalation`, one open per listing, to an eligible COUNTRY recipient; `ESCALATION_MARKET_ONLY` otherwise).
  - An escalation's market is derived from its outlet at read time; there is no stored column.
- **Option groups** have their own verdict.
  - A blocking group (FLAGGED or MANUALLY_REJECTED) blocks dish approval (`MODIFIER_GROUP_UNRESOLVED`) and is refused on read by `SELLABLE_MENU_ITEM_WHERE`.
  - `nextDishReview` is the only rule for how a dish follows its groups; a re-queued dish waits for an admin.
  - A copied group cannot launder a verdict (`MATCHES_UNRESOLVED_GROUP`).
- **Operational status:** suspend (ACTIVE→SUSPENDED), reinstate, ban (→BANNED), unban. The ERP sends `expectedStatus`, so a stale view gets a 409.
  - Listings carry two orthogonal platform controls, `adminHiddenAt` and `Meal.adminStatus`. No merchant write touches either.
  - `listingBlockers` must stay in agreement with `SELLABLE_MEAL_WHERE` (smoke-checked).
- Every moderation action purges the storefront's `city-inventory` tag via `revalidateStorefront`, which never throws.
