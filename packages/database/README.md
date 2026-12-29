# DailyBread Database Package

> **The database schema is owned by `../../../backend` (the Go repository), not by this package** (ADR-0006).
> Structure changes go through `backend/db/schema/` and a reviewed Atlas migration. There are no Prisma migrations here.
> `schema.prisma` is **hand-maintained** to describe the database. After a schema change, edit it to match and run `pnpm db:check`.
> **Never run `prisma db pull`**: on this schema it deletes every comment and writes an invalid schema.

This package is Express's **Prisma client** (`@repo/db`).

Responsibilities:

- `schema.prisma`: a hand-maintained description of the Atlas-owned database, checked by `db:check`
- Prisma Client generation
- Seed data
- Database bootstrap scripts
- Super Admin creation

---

# Development Workflow

## 1. Start PostgreSQL and build the schema (in `backend/`)

The one dev database is `backend/compose.yaml` (Postgres 17.6, port 5432).

```bash
cd ../backend
docker compose up -d --wait
atlas migrate apply --env local     # DATABASE_URL=...?search_path=public&sslmode=disable
```

---

## 2. Generate Prisma Client

```bash
pnpm db:generate
```

---

## 3. Check that `schema.prisma` matches the database

```bash
pnpm db:check     # prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
```

It is read-only. Exit 0 means no difference; exit 2 prints what differs. Fix it by editing `schema.prisma`, never by pulling.

---

## 4. Schema changes

Make them in `backend/db/schema/`, then run `atlas migrate diff <name>` and read the generated file. Apply it with `atlas migrate apply`, mirror the change in `schema.prisma`, and run `pnpm db:check`.

---

## 5. Apply the admin permission catalog (in `backend/`)

Since the 8F-2 cutover (2026-12-05) the permission catalog (permissions,
roles, role pools), the super admins' grants and the system user
(`SYSTEM_USER_ID`) are the Go backend's (Go ADR-0002 §3.4):

```bash
task admincatalog -- sync          # dry run: what would change
task admincatalog -- sync -apply   # write it
```

A new permission key is added to the Go catalog
(`backend/internal/modules/iam/internal/realms/admin/catalog`) first, then used
in Express or the ERP. CI checks every `AdminPermissions` key is active.

## 6. Seed Immutable System Data

```bash
pnpm db:seed          # geography, merchant types, finance
```

Safe to run multiple times. Cuisines, dietary tags and the reasons for admins' decisions come with
the Go backend's migrations.

---

## 7. Create the First Super Admin (in `backend/`)

Run only during initial platform setup:

```bash
task superadmin -- -email admin@example.com -name "John Doe"
```

It creates the AdminUser (super admin role, every permission, GLOBAL scope),
writes the bootstrap audit entry and sends a 30-day Clerk invitation. The TS
`db:super-admin` command was removed at the 8F-2 cutover.

---

# Development Lifecycle

```text
docker compose up -d (in backend/)

↓

atlas migrate apply   (in backend/)

↓

db:generate

↓

task admincatalog -- sync -apply   (in backend/)

↓

db:seed

↓

task superadmin -- -email … (in backend/)

↓

turbo run dev
```

---

# Production Lifecycle

```text
docker compose up

↓

atlas migrate apply   (in backend/)

↓

admincatalog sync -apply   (in backend/, every deployment)

↓

db:seed (first deployment only)

↓

superadmin (in backend/, first deployment only)

↓

start backend
```

---

# Seed Philosophy

Only immutable system data belongs in seed scripts.

Examples

✓ Roles

✓ Permissions

✓ Permission Pools

✓ Action Reasons

✓ Feature Flags

✓ System Settings

Do NOT seed:

✗ Customers

✗ Merchants

✗ Cities

✗ Meals

✗ Orders

These should be managed through the Admin UI. Countries are the exception: the geography seed loads every country as reference data, and launching one stays an admin decision.

---

# Database Ownership

The database **structure** belongs to `backend/` (ADR-0006). This package is the source of truth for:

- Prisma Client (generated from the hand-maintained `schema.prisma`, verified by `db:check`)
- Seed Data
- Bootstrap Scripts
---

# Reference

Moved from the repository root README, which had been a copy of this package's documentation.

## Environment variables

| Variable       | Required for                           |
| -------------- | -------------------------------------- |
| `DATABASE_URL` | Everything (Prisma connection string)  |

The super-admin bootstrap and the catalog sync live in the Go backend
(`task superadmin`, `task admincatalog`) and read its `.env`.
