import { describe, expect, it, vi } from "vitest"
import { deliverProfileFlags, type PendingFlag } from "./profile-flag-delivery.job"

const good = (extra = {}) => ({
  merchantId: "m1", merchantName: "Mama Pot Ltd", countryId: "c1", displayName: "Mama Pot",
  flags: [{ field: "tagline", reason: "INAPPROPRIATE_CONTENT", match: "x" }], context: "updated", ...extra,
})

function deps(rows: PendingFlag[], claimed = new Set<string>()) {
  const notify = vi.fn(async () => undefined)
  return {
    notify,
    d: {
      pending: vi.fn(async () => rows),
      claim: vi.fn(async (id: string) => (claimed.has(id) ? false : (claimed.add(id), true))),
      notify,
      now: () => new Date("2026-12-20T10:00:00Z"),
    },
  }
}

describe("profile flag delivery bridge", () => {
  it("notifies admins once per outbox message, claiming before it notifies", async () => {
    const { d, notify } = deps([{ id: "o1", payload: good() }, { id: "o2", payload: good({ context: "created" }) }])
    expect(await deliverProfileFlags(d)).toEqual({ delivered: 2, skipped: 0 })
    expect(notify).toHaveBeenCalledTimes(2)
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ merchantId: "m1", countryId: "c1", context: "updated" }))
    // A second run over the same rows (another process already claimed them) sends nothing.
    const again = deps([{ id: "o1", payload: good() }], new Set(["o1"]))
    expect(await deliverProfileFlags(again.d)).toEqual({ delivered: 0, skipped: 1 })
    expect(again.notify).not.toHaveBeenCalled()
  })

  it("claims and skips a message outside the contract instead of retrying it forever", async () => {
    const { d, notify } = deps([{ id: "o3", payload: { merchantId: "m1" } }])
    expect(await deliverProfileFlags(d)).toEqual({ delivered: 0, skipped: 1 })
    expect(d.claim).toHaveBeenCalledWith("o3")
    expect(notify).not.toHaveBeenCalled()
  })

  it("only looks back a bounded time", async () => {
    const { d } = deps([])
    await deliverProfileFlags(d)
    const since = d.pending.mock.calls[0]![0] as Date
    expect(new Date("2026-12-20T10:00:00Z").getTime() - since.getTime()).toBe(7 * 24 * 60 * 60 * 1000)
  })
})
