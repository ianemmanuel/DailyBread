# Deferred — with the reason, so it is not re-litigated

Moved out of `CLAUDE.md` (a rulebook) on 2026-12-05. Each item was deliberately left out; reopening one needs a new reason.

- **Merchant-funded featured placement** — its own system (inventory, pricing, billing, fair rotation).
- **Merchant-created categories or dietary tags** — refused: a controlled vocabulary is what filters and analytics run on, and a dietary tag is a safety claim. A "request a tag" queue is the right shape.
- **Keeping `ClerkProvider` off pages that don't need auth** — measured (~257 KB) and deferred as over-engineering.
- **Reviews** (ratings displayed are all 0; nothing writes them) · **persisted cart** · **PostGIS** (in-memory distance over a bbox prefilter, capped at 2000) · **address geocoding** · nested modifiers / per-outlet option pricing / menu hours · BOGO, co-funded campaigns, promo codes, stacking · per-offer authoring timezone · sub-national tax · effective-dated commission · KYC/PEP/retention (blocked on legal) · admin image moderation and photo takedown · hard-delete integrity for dishes · orphaned image sweep.
- **External-API pause points** (each one adapter behind an existing seam, waiting on keys): payment execution, email (`sendEmail`), content moderation (`ContentModerationProvider`), image moderation, document OCR.
- **Out of scope for identity work unless asked:** Finance role/module changes, Merchant Ops beyond Meals, an HR platform, referral notifications / approval queues, the audit redesign.

## Known gaps in admin RBAC (not built)

- Per-permission scope compatibility (a key invalid for CITY admins); referral/approval queues.
- `scripts/audit/admin-delegation-violations.sql` (read-only, not yet run) lists existing accounts today's rules would refuse.
