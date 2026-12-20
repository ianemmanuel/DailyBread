import { beforeEach, describe, expect, it, vi } from "vitest"

/* 86-ing is scoped to the member's outlets: another outlet's meal is a 404. */
const mealFindFirst = vi.fn()
const mealUpdate = vi.fn()
vi.mock("@repo/db", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  prisma: {
    merchantAccount: { findUnique: vi.fn().mockResolvedValue({ id: "m1", status: "ACTIVE" }) },
    meal: { findFirst: (...a: unknown[]) => mealFindFirst(...a), update: (...a: unknown[]) => mealUpdate(...a) },
  },
}))
vi.mock("@/lib/pino/logger", () => {
  const l: any = { info() {}, warn() {}, error() {}, debug() {} }; l.child = () => l
  return { logger: l }
})

const { setMealAvailability } = await import("./menu.service")

beforeEach(() => { mealFindFirst.mockReset(); mealUpdate.mockReset() })

describe("setMealAvailability", () => {
  it("reaches every outlet when the member does", async () => {
    mealFindFirst.mockResolvedValue({ id: "x" })
    await setMealAvailability("m1", "x", false, null)
    expect(mealFindFirst.mock.calls[0]![0].where.outletId).toBeUndefined()
    expect(mealUpdate).toHaveBeenCalled()
  })

  it("narrows to a restricted member's outlets and 404s outside them", async () => {
    mealFindFirst.mockResolvedValue(null)
    await expect(setMealAvailability("m1", "x", false, ["o1"])).rejects.toMatchObject({ statusCode: 404 })
    expect(mealFindFirst.mock.calls[0]![0].where.outletId).toEqual({ in: ["o1"] })
    expect(mealUpdate).not.toHaveBeenCalled()
  })
})
