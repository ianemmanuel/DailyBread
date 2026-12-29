# The menu in this repository

The catalogue (menu items, combos, outlet offerings and their prices, option groups, add-ons, sections, menus and their schedules, scheduled changes, photos, sold out and all their moderation) is the **Go backend's**: `../../backend/docs/catalogue.md`. Go is the only writer of its tables. **What customers see of it, whether it can be had and what it costs is the Go backend's too**: `../../backend/docs/storefront.md`. This file covers what is left in Express, and the screens.

## What Express still does

| Where | What | Until |
|---|---|---|
| `modules/merchant` and `modules/admin`, offers | Writing offers, and showing the state they are in | Offers move |
| `modules/meals/lib/pricing/offers.ts`, `lib/pricing/discount.ts` | When an offer runs, for those pages. Held equal to the Go backend by `testdata/cases.json`: one file, two copies, changed together | Offers move |
| `lib/merchants/selling.ts` | Asks the Go backend which merchants sell at all, for those pages. It fails closed | Offers move |
| `modules/tax` | Writing tax settings and categories | Tax moves |
| `modules/meals/services/reasons.service.ts` | The action-reason library (below) | Menu Part 4 |
| `modules/meals/services/pendingReview.service.ts` | The ERP's mark that something waits for review | Menu Part 4 |

- **Express writes no catalogue table** (`catalogue-writes.guard.test.ts`). `DiscountMenuItem` is the merchant module's.
- **Express prices nothing for customers and decides nothing about what is on sale.** Do not add such a rule here: change the Go backend's.
- The old `Menu` and `MenuMeal` tables have no reader and no writer. They are dropped in Part 4.

## Screens

- **Words:** screens say *Item*, *Option group*, *Add-on* and *Listing* (one item at one location). Older URLs and keys stay: ERP `/meals/dishes`, `/meals/listings`, `merchants:meals:*`.
- **ERP** menus and scheduled changes (`/meals/menus`, `/meals/scheduled`, and the panel on an outlet) are read-only: a menu holds only items the ERP moderates one by one. The **names** of menus and sections are reviewed in `/meals/names`.
- **ERP** (`/meals`, `/food-tags/item-types`, `/food-tags/allergens`): route handlers under `app/api/catalogue`. A decision sends the version that was on screen. When it is out of date the dialog closes and the page reloads; it is never retried by itself.
- **Portal** (`/meals`, `/meals/options`, `/meals/add-ons`, `/meals/scheduled`, `/menus`, `/outlets/[id]/menu`): `lib/merchant/menu.ts` on the server, `lib/queries/menu.ts` in the browser, through `app/api/catalogue`.
  - A change to a shared group or add-on goes through `useImpact`: show what it does, confirm, then save with the backend's key.
  - An item save that meets a newer version is retried only if nobody changed what the merchant edits (`saveOnLatest`). Otherwise what was typed stays, with a notice.
  - A form that would change a price or a menu with a change already scheduled shows what is coming first, and sends its id (`acknowledgedChanges`). A save that meets one nobody saw is refused and says so; the scheduled change still happens.
  - Times are typed and shown on the outlet's clock (`lib/menu/clock.ts`). The browser never turns one into an instant.
  - What customers see, and why not, is the backend's answer in words (`lib/menu/listing.ts`): never worked out in the browser.
  - Publishing, retiring or scheduling a menu asks the backend what it changes for customers first (`StatusImpactDialog`).
  - The price preview is the one price worked out in a browser, and is held to the backend's rule by `lib/menu/testdata/prices.json`: one file, two copies, changed together.
  - Outlet managers and staff see the menu, and mark items, choices and add-ons sold out where they work, with a time if they want.

## Customer app

- It displays what the backend returns. It works out no price that counts, no availability and no serving time.
- **An item's page** asks `POST /selection-quotes` through `app/api/quote` for every selection. The delivery point is added on the server, from the customer's own address or pin.
- **A price that changed** while the page was open is shown beside the old one, and is used only when the customer accepts it (`useMealQuote`).
- **An item that cannot be had** stays on the outlet's page with the reason, and the time it is back or served next when the backend knows one.
- **Allergens:** "not declared" is said in words, and is never shown as "none" (`lib/meal/allergens.ts`).
- There is no basket, checkout or order.
- Its rules are checked by scripts (`scripts/check-*.ts`), not by a test runner.

## Action reasons (`AdminActionReason`, ERP `/meals/reasons`)

- `description` is the merchant-facing text; `appliesTo` holds canonical audit verbs mapped to their governing permission (`admin/lib/reasons/reason-actions.ts`). The Go backend compares these exact verbs.
- Authoring needs `settings:action_reasons:write` AND every governing key.
- Codes are system-generated and never edited; a country row overlays the global row with the same code.
- `OTHER` is reserved (COUNTRY/GLOBAL only, with a written explanation).

## Open issue

A merchant 401 right after creating a meal. Do not change token verification until a log line (`Token verification failed`) shows `expired` with `secondsPastExp ≤ 5`.
