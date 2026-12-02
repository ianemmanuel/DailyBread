import type { Prisma } from "@repo/db"

/*
 * A merchant's temporary closure of an outlet ("closed until 17:00").
 *
 * Pure — no I/O. In lib/ because the merchant module (readiness, reopen), the
 * customer module (who may buy) and the ERP surfaces all ask the same question.
 *
 * DERIVED from the reopen time alone. The outlet used to store a separate
 * `isTemporarilyClosed` flag that only a cron could clear — and that cron was
 * never registered, so a closure never ended by itself. With the time as the
 * only input, a closure lifts the instant the clock passes it; nothing has to
 * run. This is daily trading availability, not lifecycle: it never touches
 * adminStatus or merchantDisabledAt.
 */
export function isTemporarilyClosed(closedUntil: Date | null, now: Date): boolean {
  return closedUntil !== null && closedUntil > now
}

/**
 * The SQL form of `!isTemporarilyClosed(...)`, transcribed clause by clause.
 * Agreement with the function above is pinned by temporaryClosure.test.ts.
 */
export function notTemporarilyClosedWhere(now: Date) {
  return {
    OR: [{ temporarilyClosedUntil: null }, { temporarilyClosedUntil: { lte: now } }],
  } satisfies Prisma.OutletWhereInput
}
