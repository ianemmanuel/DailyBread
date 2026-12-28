import { describe, expect, it } from "vitest"
import type { MenuSchedule } from "@/lib/queries/menus"
import { localNow, zonesOf } from "./clock"
import { ALWAYS, describeSchedule, newDate, newWindow, scheduleDraft, scheduleOf } from "./schedule"

const breakfast = { openTime: "07:00", closeTime: "11:00" }
const week: MenuSchedule = {
  alwaysOn: false,
  windows : [{ dayOfWeek: "MONDAY", ...breakfast }, { dayOfWeek: "TUESDAY", ...breakfast }, { dayOfWeek: "SATURDAY", openTime: "22:00", closeTime: "02:00" }],
  dates   : [{ date: "2026-12-25", hours: [] }, { date: "2026-12-31", hours: [{ openTime: "00:00", closeTime: "00:00" }] }],
}

describe("a menu's schedule", () => {
  it("goes back as it came, with the days that share hours in one row", () => {
    expect(scheduleDraft(week).windows.map((w) => w.days)).toEqual([["MONDAY", "TUESDAY"], ["SATURDAY"]])
    expect(scheduleOf(scheduleDraft(week))).toEqual({ schedule: week })
  })
  it("sends no weekly hours while it is always served", () => {
    expect(scheduleOf({ ...scheduleDraft(week), alwaysOn: true })).toEqual({ schedule: { ...ALWAYS, dates: week.dates } })
  })
  it("says what is unfinished", () => {
    const problem = (change: Partial<ReturnType<typeof scheduleDraft>>) => expect(scheduleOf({ ...scheduleDraft(week), ...change })).toHaveProperty("problem")
    problem({ windows: [newWindow()] })
    problem({ windows: [{ ...newWindow(), days: ["MONDAY"] }] })
    problem({ windows: [{ ...newWindow(), days: ["MONDAY"], openTime: "07:00", closeTime: "07:00" }] })
    problem({ dates: [newDate()] })
    problem({ dates: [{ ...newDate(), date: "2026-12-25" }, { ...newDate(), date: "2026-12-25" }] })
  })
  it("reads in words", () => {
    expect(describeSchedule(week)).toBe("Mon, Tue 07:00–11:00; Sat 22:00–02:00 the next day, with 2 special dates")
  })
})

it("reads the time on the outlet's clock, not the device's", () => {
  const now = new Date("2026-12-28T22:30:00Z")
  expect(localNow("Africa/Nairobi", 0, now)).toBe("2026-12-29T01:30")
  expect(localNow("Africa/Lagos", 30, now)).toBe("2026-12-29T00:00")
  expect(zonesOf([{ timezone: "B" }, { timezone: null }, { timezone: "A" }, { timezone: "B" }])).toEqual(["A", "B"])
})
