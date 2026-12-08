# Backlog — frontend

Work that is wanted but not scheduled. Unlike `docs/architecture/deferred.md` (deliberately left out), each item here is a known improvement waiting for a slot.

- **Merchant onboarding country picker fetches on the server.** `/onboarding/select` renders, hydrates, and only then fetches countries in the browser (`apps/merchant-dashboard/lib/queries/onboarding.ts` → `app/api/onboarding/countries` → `GET /api/meta/v1/countries`), so the picker shows "Loading..." for about 2.5 s in `next dev` (measured 2026-12-08; the backend answers in under 120 ms). Fetch the list in the Server Component and pass it as initial data, per *Frontend conventions* ("Fetch initial data on the server; client fetching only for interaction").
