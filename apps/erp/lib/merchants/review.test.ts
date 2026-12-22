import { describe, expect, it } from "vitest"
import { approvalPlan, blockedMessage, changedFields, formatDuration, matchKind, matchedOn } from "./review"
import type { ReviewMatch } from "@/types/review.types"

const f = (code: string, overridable: boolean) => ({ code, message: code, overridable })

describe("approvalPlan", () => {
  it("asks for a justification only when every finding can be overridden by this admin", () => {
    expect(approvalPlan([], false)).toEqual({ blocking: [], toJustify: [] })
    expect(approvalPlan([f("A", true)], true)).toEqual({ blocking: [], toJustify: [f("A", true)] })
    expect(approvalPlan([f("A", true)], false).blocking).toHaveLength(1)
    expect(approvalPlan([f("A", true), f("B", false)], true)).toEqual({ blocking: [f("B", false)], toJustify: [] })
  })
})

describe("formatDuration", () => {
  it.each([[0, "under a minute"], [59, "under a minute"], [60, "1m"], [3600, "1h"], [5400, "1h 30m"], [86400, "1d"], [93600, "1d 2h"]])(
    "%i seconds is %s", (s, out) => expect(formatDuration(s)).toBe(out))
})

it("changedFields treats null and absent alike", () => {
  expect(changedFields({ a: 1, b: null, c: "x" }, { a: 2, c: "x", d: "new" })).toEqual(["a", "d"])
})

it("explains only what it knows", () => {
  expect(blockedMessage("ESCALATED_BY_YOU")).toMatch(/escalated/)
  expect(blockedMessage("INVALID_STATUS")).toBeNull()
})

it("says what a match is and links to it", () => {
  const m = (kind: ReviewMatch["kind"], on: string[]) => ({ kind, id: "x1", on }) as ReviewMatch
  expect(matchKind(m("DECOMMISSIONED_OUTLET", []))).toEqual({ label: "decommissioned outlet", href: "/outlets/x1" })
  expect(matchKind(m("REJECTED_OUTLET_APPLICATION", [])).href).toBe("/outlets/applications/x1")
  expect(matchKind(m("BANNED_MERCHANT", [])).href).toBe("/merchants/accounts/x1")
  expect(matchKind(m("REJECTED_APPLICATION", [])).href).toBe("/merchants/applications/x1")
  expect(matchedOn(m("DECOMMISSIONED_OUTLET", ["LOCATION", "NAME"]))).toBe("location, name")
})
