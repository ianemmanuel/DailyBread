# DailyBread

A multi-country, multi-merchant meal marketplace: on-demand ordering plus meal plans. This Turborepo holds the current Express API, the three Next.js applications and the shared database package.

| Path | What |
|---|---|
| `apps/backend` | Express + TypeScript API (port 8000) |
| `apps/erp` | internal operations console (port 3002) |
| `apps/merchant-dashboard` | merchant self-service app (port 3000) |
| `apps/customer-app` | customer storefront (port 3003) |
| `packages/database` | Prisma schema, migrations, seeds and the super-admin CLI. See its [README](packages/database/README.md) |
| `packages/types`, `packages/geo`, `packages/ui` | shared contracts, geometry, design tokens |

## Getting started

```sh
pnpm install
(cd ../backend && docker compose up -d --wait && atlas migrate apply --env local)   # Postgres + schema (Go repo owns it)
pnpm db:generate
pnpm db:check       # schema.prisma matches the database
pnpm db:seed         # geography, merchant types, payment methods
pnpm dev
```

## Verifying a change

```sh
pnpm check-types
pnpm --filter backend test   # also: erp, merchant-dashboard
pnpm lint
```

Smoke scripts run against the dev database: `pnpm dlx tsx --env-file=.env scripts/smoke/<name>.ts` in `apps/backend`.

## Documentation

- `CLAUDE.md`: the engineering rulebook for this repository.
- `docs/architecture/`: the system assessment, architecture decision records, the Vendor→Merchant terminology inventory, and the modernization progress record.

A Go backend is being planned as a separate repository. Until a capability moves there, this repository's Express API and Prisma schema are authoritative (ADR-0004).
