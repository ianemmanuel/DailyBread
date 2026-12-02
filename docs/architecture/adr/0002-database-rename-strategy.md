# ADR-0002 — Rename the physical schema with forward RENAME migrations

**Status:** Accepted · 2026-12-02

## Context
Prisma can hide an old physical name behind `@@map` / `@map`. That would leave `VendorAccount` in Postgres permanently, and any non-Prisma reader (a Go service, SQL scripts, `pg_dump`) would see the old vocabulary. Nothing is deployed, but the dev database holds hand-entered data worth keeping.

## Decision
- **No `@map` layer.** The logical and physical names are the same, as they were before.
- Rename in place with **one forward migration** (`20261202090000_merchant_terminology`). It contains only `ALTER … RENAME` statements (enum values, enum types, columns, constraints, indexes, tables) plus `UPDATE`s that rewrite vocabulary stored as data. Nothing is dropped or copied, so rows, foreign keys, CHECKs and grants survive.
- The DDL is **generated from the live catalog and then reviewed**, never hand-typed. Prisma's `migrate diff` emits a rename as drop + add, which would destroy data.
- **Historical migrations are never edited.**
- **Verification, all of it required:**
  1. Deploy on a restored copy of the dev DB, and compare row counts, grants and foreign keys against the original.
  2. Replay every migration on an empty database.
  3. `migrate diff` must be empty in both cases.
  4. Then deploy to dev, after a `pg_dump` backup.

## Consequences
- Prisma-client defaults (`@default(uuid())`, `@updatedAt`) are unaffected, because they never existed in Postgres (see ADR-0004).
- Future renames follow the same recipe; `CLAUDE.md` already requires hand-written `RENAME`s.
