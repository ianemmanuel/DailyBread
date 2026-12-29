# Deferred — with the reason, so it is not re-litigated

Moved out of `CLAUDE.md` (a rulebook) on 2026-12-05. Each item was deliberately left out; reopening one needs a new reason.

- **Merchant-funded featured placement** — its own system (inventory, pricing, billing, fair rotation).
- **Merchant-created categories or dietary tags** — refused: a controlled vocabulary is what filters and analytics run on, and a dietary tag is a safety claim. A "request a tag" queue is the right shape.
- **Keeping `ClerkProvider` off pages that don't need auth** — measured (~257 KB) and deferred as over-engineering.
- **Reviews** (ratings displayed are all 0; nothing writes them) · **persisted cart** · **PostGIS** (in-memory distance over a bbox prefilter, capped at 2000) · **address geocoding** · nested modifiers / per-outlet option pricing (both still out of V1: Menu & Catalogue v0.2 §21) · BOGO, co-funded campaigns, promo codes, stacking · per-offer authoring timezone · sub-national tax · effective-dated commission · KYC/PEP/retention (blocked on legal) · admin image moderation and photo takedown · hard-delete integrity for dishes · orphaned image sweep.
- **No longer deferred (2026-12-27):** menu hours, now menu schedules in Menu & Catalogue Part 2 (`backend/docs/menu/`, v0.2 §9, §18).
- **Menu & Catalogue, later than Part 1** — limited quantity (delivered with Orders, the only thing that can count it down; its contract is in `backend/docs/storefront.md`). Dish types are no longer deferred: built in Part 4, their first names waiting for approval. An index for discovery, when a market outgrows what one feed weighs (same document, § *Routes*).
- **External-API pause points** (each one adapter behind an existing seam, waiting on keys): payment execution, email (`sendEmail`), content moderation (`ContentModerationProvider`), image moderation, document OCR.
- **Market-interest gathering** (the legacy `MarketSignal`: "a merchant or customer wants us in this place") — dropped with its table in geography slice 12 (it was empty and its routes were the old City/Zone model). It belongs to a future Growth/Marketing module, built on Geography's markets and points, not to Geography.
- **Zone alerts** — `ZONE_STATUS_CHANGED` / `ZONE_CAPABILITY_CHANGED` and `settings:zones:receive_alert` are kept but dormant since slice 12 (decision D3); they wait for a consumer of Geography's outbox events (Go ADR-0003 §9).
- **Merchant visibility through outlets** (geography slice 13, decision 4) — a MARKET admin sees no merchant account, application, compliance case, appeal or payout account, because those records have no point. Letting a market admin see a merchant because one of its outlets is placed in the market is a future feature; until then such records are never reached through a country id.
- **Out of scope for identity work unless asked:** Finance role/module changes, Merchant Ops beyond Meals, an HR platform, referral notifications / approval queues, the audit redesign.

## Known gaps in admin RBAC (not built)

- Per-permission scope compatibility (a key invalid for MARKET admins); referral/approval queues.
- `scripts/audit/admin-delegation-violations.sql` (read-only, not yet run) lists existing accounts today's rules would refuse.
