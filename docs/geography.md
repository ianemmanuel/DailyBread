# Geography — Express and the apps

Geography is the Go backend's (Go ADR-0003). This file covers how Express and the apps consume it. The Go module is described in `../../backend/docs/geography.md`. The rule every caller follows is in `../CLAUDE.md` § *Backend conventions*: decisions come only from Go, through `lib/geography/client.ts`, failing closed. What each slice shipped is in `architecture/PROGRESS.md`.

## Express consumers (ADR-0003 §5, §13-§17)

- **Merchants:** nothing. Outlet registration, edits, readiness and trading are the Go backend's, which asks Geography in-process (`../../backend/docs/merchant/PLAN.md`). Express asks Go whether an outlet may trade through `lib/outlets`, never from geography. `Outlet.zoneId` no longer exists.
- **Customers:** every customer geographic answer comes through `modules/customer/services/customer.geography.ts`.
  - Point and delivery policy are asked in batches of `GEOGRAPHY_MAX_BATCH`, and every candidate is evaluated before ranking, paging and counting. Unavailable is 503 `GEOGRAPHY_UNAVAILABLE`.
  - The customer markets and `/geo/locate` are Go routes.
  - The customer's markets (`ConsumerMarket`) are keyed by `marketplaceAreaId`. They are resolved against Geography's listed markets (`listedMarkets()`, `/internal/v1/geography/markets`) and each pin's placement. No customer path reads a City.
- **Admin MARKET reach:** point-based, resolved per request through the point policy (`MarketReach`, `meals/services/marketReach.ts`, `lib/geography/marketScope.ts`). The rule is in `../CLAUDE.md` § *Admin RBAC model*.
- **Marketing:** a MARKET promotion's market is resolved through the listed markets (`marketing.md`).
- **Outlet clocks:** an outlet's timezone is its MarketplaceArea's, as the point policy places it (`outletClocks.service.ts`).
- The legacy City/Zone model, its market signals and `@repo/geo` are gone. The one pure helper Express keeps is the distance arithmetic in `lib/delivery/distance.ts`.

## ERP

- The ERP shows the server's answer as-is (`/geography/check`).
- The Geography lists (areas, zones, restrictions, cities) return `canCreate`, the create rule itself. "New area", "New zone", "New restriction" and "Add City" show only when it is true; a MARKET admin holding a write key creates nothing.
- A MARKET scope is labelled by the session's `scope.market.name` (Go only), never by its area id.

## Location and markets (customer app)

- **Market ≠ point.** A market (a Geography MarketplaceArea, by its public name and slug, in the URL `/city/[slug]`) drives merchandising. Only a **point** (lat/lng) drives a feed, fee, ETA or order.
  - Geography (Go) places points: `GET /geo/locate` for a visitor's pin, point policy for everything Express reads.
  - The app maps both answers to one `PointPlace` (`lib/location/place.ts`) and never derives one itself.
  - **Never substitute `City.latitude/longitude` for a missing point.** It is a fly-to centroid, and Nairobi's zones don't tile the city.
- **Three things, three homes:**
  - the marketplace city (URL);
  - the delivery choice (cookie `db_delivery`, one entry **per market**: deliver to an address/pin, or browse);
  - the customer's markets ("Your cities" in the copy) and per-market defaults (`ConsumerMarket`, backend, keyed by the area; the same slug as the URL and the cookie).

  `resolveMarketChoice` (pure) and `getMarketScope` (`cache()`d per request: `delivery` / `unavailable` / `browse`) are the rules. Every market route is dynamic; crawlers get the city-wide page.
- **A saved address requires a pin** and derives its geography from it. There is no stored `cityId`/`zoneId`; geography is re-resolved on read.
  - Its `serviceability` is Geography's answer, copied.
  - Its `market` is the listed market (area) its pin is placed in, the one whose default it can be.
  - Saving is refused only for `OUTSIDE_COVERAGE` (outside every area, or the country not open).
  - A selected address is authoritative and travels as `addressId` only.
  - Selecting an address (per device, per market) and defaulting it (durable, per market) are different verbs with different endpoints.
- Browsing and setting a location are **public**; saving, checkout, orders and the account need sign-in. `/` never asks for a location; detection happens on a click.
- City inventory (`discoverCityOutlets`) applies the same visibility as the located feed, minus distance. Distance and ETA come back null, never invented. A facet must count the same ground as the filter it drives.
- **What customers see of areas:**
  - zone **names only** (`publicName`, active zones only), never capabilities, status or polygons;
  - the customer map draws no zones;
  - a restriction is only ever the generic `LOCATION_RESTRICTED` (decision 16): no category, reason or shape reaches a customer.
- Meal plans: SAMPLE data is allowed for meal plans only. It is fenced in `lib/data/market/sample/`, off in production builds, and always badged.
