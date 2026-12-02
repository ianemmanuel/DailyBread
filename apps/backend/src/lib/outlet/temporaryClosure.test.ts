import { describe, it, expect } from "vitest"
import { isTemporarilyClosed, notTemporarilyClosedWhere } from "./temporaryClosure"

const NOW = new Date("2026-12-02T12:00:00Z")
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000)

/** Evaluates the SQL predicate's shape in JS: OR of `null` / `{ lte }` clauses. */
function matchesWhere(closedUntil: Date | null, now: Date): boolean {
  return notTemporarilyClosedWhere(now).OR.some((clause) => {
    const cond = clause.temporarilyClosedUntil
    if (cond === null) return closedUntil === null
    return closedUntil !== null && closedUntil <= cond.lte
  })
}

describe("isTemporarilyClosed", () => {
  it("is closed only while the reopen time is in the future", () => {
    expect(isTemporarilyClosed(minutes(30), NOW)).toBe(true)
    expect(isTemporarilyClosed(minutes(-1), NOW)).toBe(false)
    expect(isTemporarilyClosed(null, NOW)).toBe(false)
  })

  it("lifts exactly at the reopen time, with nothing having to run", () => {
    expect(isTemporarilyClosed(NOW, NOW)).toBe(false)
  })
})

describe("notTemporarilyClosedWhere agrees with isTemporarilyClosed", () => {
  for (const [label, until] of [
    ["never closed", null],
    ["closed for 30 more minutes", minutes(30)],
    ["closure ended a minute ago", minutes(-1)],
    ["reopens this instant", NOW],
  ] as const) {
    it(label, () => {
      expect(matchesWhere(until, NOW)).toBe(!isTemporarilyClosed(until, NOW))
    })
  }
})
