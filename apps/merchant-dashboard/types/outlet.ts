import type {
  MerchantOutletGoLiveStatus as OutletGoLiveStatus, OutletClearanceStatus, OutletGoLiveBlocker,
  OutletInspectionStatus, OutletInspectionRow, OutletMealPlanReadiness, OutletMealPlanBlocker,
} from "@repo/types/merchant-app"
export type {
  OutletGoLiveStatus, OutletClearanceStatus, OutletGoLiveBlocker,
  OutletInspectionStatus, OutletInspectionRow, OutletMealPlanReadiness, OutletMealPlanBlocker,
}

export type OutletAdminStatus  = "ACTIVE" | "SUSPENDED" | "SUSPENDED_COMPLIANCE" | "BANNED"
/** The outlet's lifecycle (merchant PLAN 1.5). */
export type OutletLifecycleStatus = "PENDING_ACTIVATION" | "ACTIVE" | "SUSPENDED" | "DECOMMISSIONED"
export type OutletReviewStatus = "AUTO_APPROVED" | "FLAGGED" | "MANUALLY_APPROVED" | "MANUALLY_REJECTED"

export interface OperatingHours {
  id        : string
  dayOfWeek : string
  openTime  : string
  closeTime : string
  isClosed  : boolean
  isActive  : boolean
}

export interface Outlet {
  id                    : string
  merchantId              : string
  cityId                : string
  name                  : string
  slug                  : string | null
  avatar                : string | null
  bio                   : string | null
  addressLine1          : string
  addressLine2          : string | null
  neighborhood          : string | null
  postalCode            : string | null
  latitude              : number
  longitude             : number
  deliveryRadius        : number | null
  /** MINOR UNITS. Null means not set, which is not the same as zero. */
  deliveryFeeMinor      : number | null
  minimumOrderMinor     : number | null
  phone                 : string | null
  email                 : string | null
  isMainOutlet          : boolean
  ratings               : number          // maps to Prisma Outlet.ratings (Float @default(0))
  totalReviews          : number
  status                : OutletLifecycleStatus
  adminStatus           : OutletAdminStatus
  reviewStatus          : OutletReviewStatus
  clearanceStatus       : OutletClearanceStatus
  flagReasons           : string[]
  flaggedAt             : string | null
  isTemporarilyClosed   : boolean
  temporarilyClosedUntil: string | null
  merchantDisabledAt      : string | null
  createdAt             : string
  city                  : { id: string; name: string } | null
  /*
   * DERIVED by the backend from the merchant's profile plus the dishes this
   * outlet actually sells — no longer the OutletCuisine join, which nothing
   * ever wrote, so this list was always empty. Flat now, not { cuisine: ... }.
   */
  cuisines              : { id: string; name: string; slug: string }[]
  operatingHours        : OperatingHours[]
  _count?               : { meals: number }
  /** Present on the single-outlet detail response (getOutlet). */
  goLiveStatus?         : OutletGoLiveStatus
  mealPlanReadiness?    : OutletMealPlanReadiness
}

interface OutletPayload {
  name           : string
  addressLine1   : string
  addressLine2?  : string
  cityId         : string
  neighborhood?  : string
  postalCode?    : string
  latitude       : number
  longitude      : number
  phone?         : string
  email?         : string
  bio?           : string
  deliveryRadius?: number
  minimumOrderMinor? : number
  deliveryFeeMinor?  : number
}

export interface UpdateOutletPayload extends Partial<OutletPayload> {}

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