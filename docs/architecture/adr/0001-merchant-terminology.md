# ADR-0001 — Merchant is the canonical business term

**Status:** Accepted · 2026-12-02

## Context
The codebase called DailyBread's sellers "vendors". The business has adopted **Merchant**, and a new Go backend is about to be designed. A second vocabulary carried into a new codebase is how fields get silently dropped between producer and consumer (bug class #1).

## Decision
- **Merchant** replaces Vendor everywhere it names DailyBread's seller: schema, code, APIs, permissions, Clerk app label, env keys, UI copy and docs.
- The rename is **mechanical and case-preserving** (`vendor→merchant`, `Vendor→Merchant`, `VENDOR→MERCHANT`). Every new name can be predicted from the old one, and a residual scan proves completeness.
- Names chosen with the product owner:
  - `MerchantAccount`, not `Merchant`. It parallels `ConsumerAccount` and keeps the rename 1:1.
  - `MerchantType` for the merchant classification. The ERP UI keeps calling it "Merchant categories".
  - `apps/merchant-dashboard` for the merchant-facing app.
- "Vendor" remains only where it means a third-party supplier, plus the cases listed in `docs/architecture/terminology.md`.

## Consequences
- **One external action is required:** the Clerk *merchant* application's webhook endpoint must change to `/webhooks/clerk/merchant`.
- Deployment env keys change (`CLERK_MERCHANT_*`, `MERCHANT_DASHBOARD_URL`).
- Bookmarked ERP URLs under `/vendors` break. Acceptable: nothing is deployed.
- Existing R2 objects keep `vendors/…` keys; new uploads use `merchants/…`.
