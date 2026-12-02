# ADR-0003 — API contracts: OpenAPI owned by the backend, adopted per capability

**Status:** Accepted (direction) · tooling deferred to Stage 6 · 2026-12-02

## Context
Today the contract is hand-written TypeScript in `@repo/types`, imported by both Express and the frontends:
- Nothing checks at runtime that a response matches its type.
- `@repo/types/enums` hand-mirrors Prisma enums.
- Go cannot import TypeScript. Once Go serves an endpoint, the shared type becomes an unverified promise on both sides.

## Decision
1. **The backend owns the contract** as an OpenAPI 3.1 document. Frontends consume **generated TypeScript types** (`openapi-typescript`: types only, no runtime client, no new runtime dependency). Hand-written frontend copies of a backend shape are retired as each capability is covered.
2. **Adopt it per capability, starting with the first capability built in Go.**
   - The spec for that capability is written with it. Go is tested against the spec; the frontend compiles against generated types.
   - Express routes are **not** retro-annotated wholesale: 300+ routes, little value until a second implementation exists.
   - An Express capability gets a spec when it is about to migrate.
3. **Until then, guard the drift we have:**
   - A compile-time agreement check (`apps/backend/src/lib/contracts/enumMirrors.ts`) pins each of the 23 `@repo/types/enums` mirrors to its Prisma enum (Stage 4).
   - The `@repo/types` package keeps working unchanged.
4. **Frontend routing stays implementation-blind.** Every app uses one `BACKEND_API_URL`. A path-based gateway (Stage 6) decides whether Express or Go serves a path; versioned path prefixes (`/merchant/v1`, `/admin/v1`, `/customer/v1`, `/meta/v1`) are the unit of routing.

## Open (decide in Stage 5)
- Where the spec file lives: the Go repository (the owner), with the Turborepo generating types from it via a workspace-relative path in development and a published artifact later.
- Spec-first versus code-first generation in Go.

## Consequences
- During the transition two contract sources coexist: `@repo/types` for Express-served capabilities and OpenAPI for migrated ones. The boundary is per capability, never per endpoint inside a capability.
