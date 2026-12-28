import type { MenuCurrency } from "./money"
import { describePrice } from "./pricing"
import type { PendingChange } from "@/lib/queries/menu"

/*
 * Times on an OUTLET's clock, whatever clock the device is on. A date and time
 * is sent and served as "YYYY-MM-DDTHH:mm", exactly what a datetime-local field
 * holds, and the backend turns it into an instant: this app never does.
 */

/** Now, or some minutes from now, on a clock. */
export function localNow(timezone: string, plusMinutes = 0, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(now.getTime() + plusMinutes * 60_000))
  const at = (type: string) => parts.find((p) => p.type === type)!.value
  return `${at("year")}-${at("month")}-${at("day")}T${at("hour")}:${at("minute")}`
}

/** "Fri, 2 Jan 2027, 09:00" */
export const localLabel = (local: string) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  }).format(new Date(`${local}:00Z`))

export const zoneLabel = (timezone: string) => `${timezone.replaceAll("_", " ")} time`

/** The different clocks some outlets keep. */
export const zonesOf = (outlets: { timezone: string | null }[]) =>
  [...new Set(outlets.flatMap((o) => o.timezone ?? []))].sort()

/** What a scheduled change will do, and when. */
export function describeChange(change: PendingChange, currency: MenuCurrency): string {
  const what = change.kind === "MENU_PUBLISH" ? "The menu is published"
    : change.kind === "MENU_RETIRE" ? "The menu is retired"
    : `${change.kind === "ITEM_PRICE" ? "The main price" : "The price here"} becomes ${change.price ? describePrice(change.price, currency) : "another"}`
  return `${what} on ${localLabel(change.localTime)} (${zoneLabel(change.timezone)})`
}
