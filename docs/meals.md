# The menu in this repository

The catalogue (menu items, combos, outlet offerings and their prices, option groups, add-ons, sections, menus and their schedules, scheduled changes, photos, sold out and all their moderation) is the **Go backend's**: `../../backend/docs/catalogue.md`. Go is the only writer of its tables. This file covers what is left in Express, and the ERP and Portal screens.

## What Express still does

| Where | What | Until |
|---|---|---|
| `modules/meals/services/menuPricing.service.ts` | Merchant `/menu-pricing`: the offers running on items, and the tax they are priced with | Offers and Tax move |
| `modules/meals/services/reasons.service.ts` | The action-reason library (below) | Menu Part 4 |
| `modules/customer` | The storefront, discovery and `POST /cart/price`, reading the catalogue tables | Menu Part 3 |

- **Express writes no catalogue table** (`catalogue-writes.guard.test.ts`). `DiscountMenuItem` is the merchant module's.
- **What a customer may be shown** is `lib/visibility.ts` (`SELLABLE_MENU_ITEM_WHERE`, `SELLABLE_MEAL_WHERE`). It says the same as the Go backend's `sellable.sql`; change both together. Combos are not sellable before Part 3.
- **What an outlet charges** is `effectiveListPriceMinor` (`lib/menu.rules.ts`): the item's price, the outlet's own, or an amount or a percentage more or less. `lib/testdata/prices.json` is the Go backend's own fixture: change both copies together.
- **What an outlet is out of:** an item, a choice or an add-on may be sold out at one outlet until a time, read from the clock. A choice that is out there is shown sold out; an item whose compulsory group has too little left there is sold out.
- **Reading a choice:** a choice's name and price are its own, or its add-on's when it has one. A group may set its own price for an add-on. `lib/choices.ts` is the one place that resolves this; an add-on that is archived or held is left out, and the item stays on sale.
- Option selection is enforced in `validateSelection` (`lib/pricing/line.ts`); nothing is pre-selected.
- The old `Menu` and `MenuMeal` tables have no reader and no writer; the Go backend copied them into its own. They are dropped in Part 4.

## Screens

- **Words:** screens say *Item*, *Option group*, *Add-on* and *Listing* (one item at one location). Older URLs and keys stay: ERP `/meals/dishes`, `/meals/listings`, `merchants:meals:*`.
- **ERP** menus and scheduled changes (`/meals/menus`, `/meals/scheduled`, and the panel on an outlet) are read-only: a menu holds only items the ERP moderates one by one.
- **ERP** (`/meals`, `/food-tags/item-types`, `/food-tags/allergens`): route handlers under `app/api/catalogue`. A decision sends the version that was on screen. When it is out of date the dialog closes and the page reloads; it is never retried by itself.
- **Portal** (`/meals`, `/meals/options`, `/meals/add-ons`, `/meals/scheduled`, `/menus`, `/outlets/[id]/menu`): `lib/merchant/menu.ts` on the server, `lib/queries/menu.ts` in the browser, through `app/api/catalogue`.
  - A change to a shared group or add-on goes through `useImpact`: show what it does, confirm, then save with the backend's key.
  - An item save that meets a newer version is retried only if nobody changed what the merchant edits (`saveOnLatest`). Otherwise what was typed stays, with a notice.
  - A form that would change a price or a menu with a change already scheduled shows what is coming first, and sends its id (`acknowledgedChanges`). A save that meets one nobody saw is refused and says so; the scheduled change still happens.
  - Times are typed and shown on the outlet's clock (`lib/menu/clock.ts`). The browser never turns one into an instant.
  - The menu, arrangement and combo screens say that customers do not see them yet (`NotLiveYet`). Remove that with Part 3.
  - Outlet managers and staff see the menu, and mark items, choices and add-ons sold out where they work, with a time if they want.

## Action reasons (`AdminActionReason`, ERP `/meals/reasons`)

- `description` is the merchant-facing text; `appliesTo` holds canonical audit verbs mapped to their governing permission (`admin/lib/reasons/reason-actions.ts`). The Go backend compares these exact verbs.
- Authoring needs `settings:action_reasons:write` AND every governing key.
- Codes are system-generated and never edited; a country row overlays the global row with the same code.
- `OTHER` is reserved (COUNTRY/GLOBAL only, with a written explanation).

## Open issue

A merchant 401 right after creating a meal. Do not change token verification until a log line (`Token verification failed`) shows `expired` with `secondsPastExp ≤ 5`.
