import type { MenuHours, MenuSchedule, MenuStatus } from "@/lib/queries/menus"

/*
 * When a menu is served, while it is edited: pure. The backend keeps one row for
 * each day's window; a merchant thinks "these days, from then to then", so the
 * days with the same hours are one row here.
 */

export const MENU_STATUS: Record<MenuStatus, { label: string; description: string }> = {
  DRAFT    : { label: "Draft", description: "Only your team sees it. Save your changes first, then publish it." },
  PUBLISHED: { label: "Published", description: "It is served at its locations, at its times." },
  RETIRED  : { label: "Retired", description: "It is served nowhere, and kept as it was. You can publish it again." },
}

export const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const
export const DAY: Record<string, string> = {
  MONDAY: "Mon", TUESDAY: "Tue", WEDNESDAY: "Wed", THURSDAY: "Thu", FRIDAY: "Fri", SATURDAY: "Sat", SUNDAY: "Sun",
}

export interface WindowDraft extends MenuHours { key: string; days: string[] }
export interface DateDraft { key: string; date: string; hours: (MenuHours & { key: string })[] }
export interface ScheduleDraft { alwaysOn: boolean; windows: WindowDraft[]; dates: DateDraft[] }

let seq = 0
const key = () => `k${++seq}`

export const newWindow = (): WindowDraft => ({ key: key(), days: [], openTime: "", closeTime: "" })
export const newDate   = (): DateDraft => ({ key: key(), date: "", hours: [] })
export const newHours  = () => ({ key: key(), openTime: "", closeTime: "" })
export const ALWAYS: MenuSchedule = { alwaysOn: true, windows: [], dates: [] }

export function scheduleDraft(s: MenuSchedule): ScheduleDraft {
  const windows: WindowDraft[] = []
  for (const w of s.windows) {
    const row = windows.find((x) => x.openTime === w.openTime && x.closeTime === w.closeTime)
    if (row) row.days.push(w.dayOfWeek)
    else windows.push({ key: key(), days: [w.dayOfWeek], openTime: w.openTime, closeTime: w.closeTime })
  }
  return {
    alwaysOn: s.alwaysOn, windows,
    dates: s.dates.map((d) => ({ key: key(), date: d.date, hours: d.hours.map((h) => ({ key: key(), ...h })) })),
  }
}

const unfinished = (h: MenuHours) => !h.openTime || !h.closeTime || (h.openTime === h.closeTime && h.openTime !== "00:00")

/** The schedule as a save sends it, or what is wrong with what is typed. */
export function scheduleOf(d: ScheduleDraft): { schedule: MenuSchedule } | { problem: string } {
  const windows = d.alwaysOn ? [] : d.windows
  if (windows.some((w) => w.days.length === 0)) return { problem: "Pick at least one day for each set of hours." }
  if (windows.some(unfinished) || d.dates.some((x) => x.hours.some(unfinished)))
    return { problem: "Give each set of hours a start and a different end. For the whole day use 00:00 to 00:00." }
  if (d.dates.some((x) => !x.date)) return { problem: "Pick the day for each special date." }
  if (new Set(d.dates.map((x) => x.date)).size < d.dates.length) return { problem: "A special date is there twice. Give all its hours in one entry." }
  const hours = ({ openTime, closeTime }: MenuHours) => ({ openTime, closeTime })
  return { schedule: {
    alwaysOn: d.alwaysOn,
    windows : windows.flatMap((w) => w.days.map((dayOfWeek) => ({ dayOfWeek, ...hours(w) }))),
    dates   : d.dates.map((x) => ({ date: x.date, hours: x.hours.map(hours) })),
  } }
}

const range = (h: MenuHours) => h.openTime === "00:00" && h.closeTime === "00:00" ? "all day"
  : `${h.openTime}–${h.closeTime}${h.closeTime <= h.openTime ? " the next day" : ""}`

/** "Mon, Tue 07:00–11:00; Sat 09:00–13:00", and how many dates differ. */
export function describeSchedule(s: MenuSchedule): string {
  const week = s.alwaysOn ? "Always" : scheduleDraft(s).windows.map((w) => `${w.days.map((d) => DAY[d]).join(", ")} ${range(w)}`).join("; ") || "No weekly hours"
  return s.dates.length ? `${week}, with ${s.dates.length} special date${s.dates.length === 1 ? "" : "s"}` : week
}
