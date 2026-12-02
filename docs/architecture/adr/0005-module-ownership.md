# ADR-0005 — Module ownership is by business capability

**Status:** Accepted · 2026-12-02

## Context
The Express backend is sliced by **actor**:
- `admin` is everything the ERP calls (21.5k lines; IAM, geography, the merchant admin side, compliance, finance admin, catalogue admin).
- `merchant` is merchant self-service.
- `customer`.

The result: one capability's rules sit in two modules, and other modules import IAM utilities through `admin/*` (assessment §2–§4).

## Decision
- The **target** is capability modules that own their tables and expose a small contract:
  - IAM
  - Merchant Management
  - Catalogue
  - Geography
  - Compliance
  - Finance
  - Pricing & Promotions
  - Tax
  - Marketing
  - Customer
  - Orders, Delivery, Meal plans and Notifications later

  The table assignment is in assessment §10. Actor-specific HTTP surfaces (ERP, merchant app, storefront) are *routers over* those modules, not modules themselves.
- **The Go backend is built in this shape from the start.**
- **The Express backend is not restructured to match.** Each capability gets its boundaries when it is rebuilt in Go. In Express we only:
  - stop new deep imports: cross-module access goes through a module's `index.ts` barrel;
  - add the missing `merchant` barrel and route `admin`'s deep imports through it (Stage 4).
- Merchant Management **coordinates** readiness (`canGoLive`) but does not own compliance evidence, payout accounts or zones. It asks Compliance, Finance and Geography.
- IAM is distinct from Merchant Management:
  - A merchant user's *identity* (Clerk link, ban state) is IAM's.
  - The merchant *business* and its *membership* rules are Merchant Management's.

## Open
- **Merchant memberships.** Today one login owns exactly one merchant (`MerchantAccount.userId @unique`). Multi-brand or multi-country operators and merchant staff with outlet-level scope need a membership model. This is a product decision required before Go's Merchant module is designed.
