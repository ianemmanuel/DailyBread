# The menu in this repository

The catalogue (menu items, outlet offerings, option groups, add-ons, sections, photos, sold out and all their moderation) is the **Go backend's**: `../../backend/docs/catalogue.md`. Go is the only writer of its tables. This file covers what is left in Express, and the ERP and Portal screens.

## What Express still does

| Where | What | Until |
|---|---|---|
| `modules/meals/services/menus.service.ts` | An outlet's meal-plan menus (`Menu`, `MenuMeal`) and their logos: merchant `/menu/menus`, `/menu/images`; ERP `/merchants/meals/menus`, read-only | Menu Part 2 |
| `modules/meals/services/menuPricing.service.ts` | Merchant `/menu-pricing`: the offers running on items, and the tax they are priced with | Offers and Tax move |
| `modules/meals/services/reasons.service.ts` | The action-reason library (below) | Menu Part 4 |
| `modules/customer` | The storefront, discovery and `POST /cart/price`, reading the catalogue tables | Menu Part 3 |

- **Express writes no catalogue table** (`catalogue-writes.guard.test.ts`). `DiscountMenuItem` is the merchant module's.
- **What a customer may be shown** is `lib/visibility.ts` (`SELLABLE_MENU_ITEM_WHERE`, `SELLABLE_MEAL_WHERE`). It says the same as the Go backend's `sellable.sql`; change both together.
- **Reading a choice:** a choice's name and price are its own, or its add-on's when it has one. A group may set its own price for an add-on. `lib/choices.ts` is the one place that resolves this; an add-on that is archived or held is left out, and the item stays on sale.
- Option selection is enforced in `validateSelection` (`lib/pricing/line.ts`); nothing is pre-selected.
- A `Menu` holds offerings its own outlet has: the foreign keys include `outletId`, so the database refuses others.

## Screens

- **Words:** screens say *Item*, *Option group*, *Add-on* and *Listing* (one item at one location). Older URLs and keys stay: ERP `/meals/dishes`, `/meals/listings`, `merchants:meals:*`.
- **ERP** (`/meals`, `/food-tags/item-types`, `/food-tags/allergens`): route handlers under `app/api/catalogue`. A decision sends the version that was on screen. When it is out of date the dialog closes and the page reloads; it is never retried by itself.
- **Portal** (`/meals`, `/meals/options`, `/meals/add-ons`): `lib/merchant/menu.ts` on the server, `lib/queries/menu.ts` in the browser, through `app/api/catalogue`.
  - A change to a shared group or add-on goes through `useImpact`: show what it does, confirm, then save with the backend's key.
  - An item save that meets a newer version is retried only if nobody changed what the merchant edits (`saveOnLatest`). Otherwise what was typed stays, with a notice.
  - Outlet managers and staff see the menu and mark items sold out where they work.

## Action reasons (`AdminActionReason`, ERP `/meals/reasons`)

- `description` is the merchant-facing text; `appliesTo` holds canonical audit verbs mapped to their governing permission (`admin/lib/reasons/reason-actions.ts`). The Go backend compares these exact verbs.
- Authoring needs `settings:action_reasons:write` AND every governing key.
- Codes are system-generated and never edited; a country row overlays the global row with the same code.
- `OTHER` is reserved (COUNTRY/GLOBAL only, with a written explanation).

## Open issue

A merchant 401 right after creating a meal. Do not change token verification until a log line (`Token verification failed`) shows `expired` with `secondsPastExp ≤ 5`.
