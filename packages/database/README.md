# DailyBread Database Package

> **The database schema is owned by `../../../backend` (the Go repository), not by this package** (ADR-0006).
> Structure changes go through `backend/db/schema/` and a reviewed Atlas migration.
> **Schema freeze until the cutover:** do not run `db:migrate` or `db:deploy`, and do not add a migration here. At the cutover `prisma/migrations` is deleted, and `schema.prisma` is refreshed by `prisma db pull` into the committed file (never `--force`).

This package is Express's **Prisma client** (`@repo/db`).

Responsibilities:

- `schema.prisma` as a client description, refreshed from the live database by re-introspection
- Prisma Client generation
- Seed data
- Database bootstrap scripts
- Super Admin creation

---

# Development Workflow

## 1. Start PostgreSQL

From the repository root

```bash
pnpm docker:dev:up
```

Verify

```bash
pnpm docker:dev:ps
```

---

## 2. Generate Prisma Client

```bash
pnpm db:generate
```

---

## 3. Create Migration — retired

Schema changes are made in `backend/` (Atlas). `pnpm db:migrate` is frozen and is removed at the cutover.

---

## 4. Deploy Existing Migrations — retired

`atlas migrate apply` in `backend/` builds the database. `pnpm db:deploy` is frozen and is removed at the cutover.

---

## 5. Seed Immutable System Data

Seeds:

- Roles
- Permissions
- Role Permission Pools
- Action Reasons

```bash
pnpm db:seed:admin
```

Safe to run multiple times.

---

## 6. Create the First Super Admin

Run only during initial platform setup.

```bash
pnpm db:super-admin \
-- --email admin@example.com \
--first John \
--last Doe
```

The script:

- creates the AdminUser
- assigns the Super Admin role
- grants all permissions
- assigns Global scope
- sends Clerk invitation

---

# Development Lifecycle

```text
docker:dev:up

↓

atlas migrate apply   (in backend/)

↓

db:generate

↓

db:seed:admin

↓

db:super-admin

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

db:seed:admin (first deployment only)

↓

db:super-admin (first deployment only)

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

✗ Countries

✗ Meals

✗ Orders

These should be managed through the Admin UI.

---

# Database Ownership

The database **structure** belongs to `backend/` (ADR-0006). This package is the source of truth for:

- Prisma Client (generated from the re-introspected `schema.prisma`)
- Seed Data
- Bootstrap Scripts
---

# Reference

Moved from the repository root README, which had been a copy of this package's documentation.

## Environment variables

| Variable                  | Required for                                  |
| -------------------------- | ---------------------------------------------- |
| `DATABASE_URL`             | Everything (Prisma connection string)          |
| `CLERK_ADMIN_SECRET_KEY`   | `db:super-admin` (sends the Clerk invitation)  |
| `ADMIN_APP_URL`            | `db:super-admin` (invite redirect URL; falls back to `http://localhost:3002`) |

## Creating the first super admin

`src/commands/create-super-admin.ts` creates the initial `AdminUser` row,
grants it every `super_admin` permission, assigns `GLOBAL` scope, writes a
bootstrap `AuditLog` entry, and sends the Clerk invitation. It's meant to be
run once per environment, by a developer, from a terminal — **never** wire
it up as an API route.

Prerequisites:

- `db:seed:admin` must have already run (the `super_admin` role + its
  permissions need to exist).
- `DATABASE_URL` and `CLERK_ADMIN_SECRET_KEY` must be set.

### Usage

The CLI accepts email/name as flags, prompts for anything you leave out,
and always shows a confirmation summary before writing anything to the
database.

**Fully interactive — just run it and answer the prompts:**

```powershell 
pnpm db:super-admin --
```

**Email supplied, name prompted:**

```powershell
pnpm db:super-admin -- --email admin@dailybread.co.ke
```

**Everything supplied, no prompts — explicit name parts:**

```powershell
pnpm db:super-admin -- --email admin@dailybread.co.ke --first Emmanuel --middle Ian --last Odhiambo
```

**Everything supplied, no prompts — single `--name` flag:**

```powershell
pnpm db:super-admin -- --email admin@dailybread.co.ke --name "Emmanuel Ian Odhiambo"
```

`--name` splits on whitespace: first token → first name, last token → last
name, anything in between → middle name. `--middle` is always optional —
if you leave it out entirely, you'll get an optional prompt you can skip
by pressing Enter.

You can mix flags and prompts freely — e.g. pass `--email` and `--first`
and it'll only ask you for the last name.

> **PowerShell notes:** the `--` immediately after `db:super-admin` is
> required so pnpm forwards the flags to the script instead of trying to
> parse them itself. PowerShell also doesn't support `\` line continuation
> the way bash does — keep the command on one line, or use a backtick
> `` ` `` at the end of each line if you want to split it up.

### What happens on success

```
✓ AdminUser row created (status: invited)
✓ All super_admin permissions granted
✓ GLOBAL scope assigned
✓ Bootstrap AuditLog entry written (adminUserId: null — no acting admin exists yet)
✓ Clerk invitation sent
```

The account stays in `invited` status until the person accepts the Clerk
invitation and signs up; the Clerk webhook then flips it to `active` and
populates `clerkUserId`.

### If it fails partway

If the Clerk invitation fails after the database row is created, the
script rolls back everything it wrote (the `AdminUser` row, its scopes,
its permissions, and the bootstrap audit entry) so re-running the command
doesn't hit a duplicate-email error.

### Re-running

The script checks for an existing `AdminUser` with the same email before
doing anything, so it's safe to re-run — you'll just get a clear error
telling you the account already exists (with its id and status) instead of
a database constraint failure.