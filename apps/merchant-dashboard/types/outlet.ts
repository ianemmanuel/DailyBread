import type { OperatingDay, OutletRecord } from "@repo/types/merchant-app"

/** An outlet as the backend lists it; its own page has a MerchantOutletDetail. */
export type Outlet = OutletRecord
export type OperatingHours = OperatingDay

export const DAYS_OF_WEEK = [
  "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY",
] as const
export type DayOfWeek = typeof DAYS_OF_WEEK[number]

export const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY   : "Mon",
  TUESDAY  : "Tue",
  WEDNESDAY: "Wed",
  THURSDAY : "Thu",
  FRIDAY   : "Fri",
  SATURDAY : "Sat",
  SUNDAY   : "Sun",
}

// The merchant's cities (Go, geography slice 9): id and name only since slice 12.
export interface City { id: string; name: string }
