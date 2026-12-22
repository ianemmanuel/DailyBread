import { describe, expect, it, vi } from "vitest"
import { deliverAppealNotices, type PendingNotice } from "./appeal-notice-delivery.job"

const notice = (extra = {}) => ({ appealId: "a1", event: "escalated", countryId: "c1", subjectName: "Mama Pot", ...extra })

function deps(rows: PendingNotice[], claimed = new Set<string>()) {
  const notify = vi.fn(async () => undefined)
  const holders = vi.fn(async () => ["admin-1", "admin-2"])
  return {
    notify, holders,
    d: {
      pending: vi.fn(async () => rows),
      claim: vi.fn(async (id: string) => (claimed.has(id) ? false : (claimed.add(id), true))),
      holders, notify, now: () => new Date("2026-12-22T10:00:00Z"),
    },
  }
}

describe("appeal notice delivery bridge", () => {
  it("tells the country's escalation receivers and stale-alert holders", async () => {
    const { d, notify, holders } = deps([{ id: "o1", payload: notice() }, { id: "o2", payload: notice({ event: "stale_unclaimed" }) }])
    expect(await deliverAppealNotices(d)).toEqual({ delivered: 2, skipped: 0 })
    expect(holders.mock.calls).toEqual([["merchants:appeals:receive_escalation", "c1"], ["merchants:appeals:receive_stale_alert", "c1"]])
    expect(notify).toHaveBeenCalledTimes(4)
    expect(notify).toHaveBeenCalledWith("admin-1", expect.objectContaining({ type: "APPEAL_ESCALATED" }), "a1")
  })

  it("tells only the named admin that an appeal was resolved, by its outcome", async () => {
    const { d, notify, holders } = deps([
      { id: "o1", payload: notice({ event: "resolved", outcome: "OVERTURNED", recipientAdminId: "logger" }) },
      { id: "o2", payload: notice({ event: "resolved", outcome: "UPHELD" }) },
    ])
    expect(await deliverAppealNotices(d)).toEqual({ delivered: 2, skipped: 0 })
    expect(holders).not.toHaveBeenCalled()
    expect(notify).toHaveBeenCalledTimes(1)
    expect(notify).toHaveBeenCalledWith("logger", expect.objectContaining({ type: "APPEAL_RESOLVED", title: "Appeal overturned" }), "a1")
  })

  it("sends nothing twice, and does not retry a message outside the contract", async () => {
    const { d, notify } = deps([{ id: "o1", payload: notice() }, { id: "o2", payload: { appealId: "a1" } }], new Set(["o1"]))
    expect(await deliverAppealNotices(d)).toEqual({ delivered: 0, skipped: 2 })
    expect(notify).not.toHaveBeenCalled()
  })
})
