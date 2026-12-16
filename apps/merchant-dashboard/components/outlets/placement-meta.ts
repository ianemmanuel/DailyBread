import { CheckCircle2, Ban, Clock, type LucideIcon } from "lucide-react"
import type { GeographyReasonCode, MerchantPlacement } from "@repo/types/merchant-app"

/*
 * The one place outlet placement is put into words for a merchant.
 *
 * The Go backend decides (geography slice 9) and sends codes only — whether
 * an outlet may be registered at the pin and, when not, Geography's reason
 * codes; this file owns the phrasing, the same split lib/readiness.ts uses
 * for MerchantGoLiveBlocker. Colours are plain hex because they also feed
 * Mapbox paint expressions.
 *
 * Wording rule (Go ADR-0003 decision 16): generic. Never a restriction's
 * reason or category, never how an area is configured.
 */

export interface PlacementMeta {
  headline: string
  detail  : string
  color   : string
  icon    : LucideIcon
  tone    : "positive" | "neutral" | "blocked"
}

export const AREA_OPEN_COLOR   = "#10b981"
export const AREA_CLOSED_COLOR = "#94a3b8"

const ALLOWED: PlacementMeta = {
  headline: "You can register an outlet here",
  detail  : "What customers can order from this outlet depends on what's open in the area; your outlet page shows it once it's saved.",
  color   : AREA_OPEN_COLOR,
  icon    : CheckCircle2,
  tone    : "positive",
}

const OUTSIDE: PlacementMeta = {
  headline: "That's outside the areas we cover",
  detail  : "Move the pin inside one of the highlighted areas to continue.",
  color   : "#ef4444",
  icon    : Ban,
  tone    : "blocked",
}

const NOT_HERE: PlacementMeta = {
  headline: "Outlets can't be registered at this location right now",
  detail  : "Try a different spot, or contact support if this is where your kitchen is.",
  color   : "#ef4444",
  icon    : Ban,
  tone    : "blocked",
}

/** Merchant words for Go's registration refusals (the first, strongest reason leads). */
const REFUSAL: Record<GeographyReasonCode, PlacementMeta> = {
  OUTSIDE_MARKETPLACE_AREA  : OUTSIDE,
  OTHER_MARKETPLACE_AREA    : OUTSIDE,
  REGISTRATION_CLOSED       : {
    headline: "Outlet registration isn't open in this area yet",
    detail  : "We cover this area but aren't taking new outlets here yet. Areas open for registration are shaded green.",
    color   : AREA_CLOSED_COLOR,
    icon    : Clock,
    tone    : "blocked",
  },
  COUNTRY_NOT_OPEN          : {
    headline: "New outlets can't be registered in your country right now",
    detail  : "Please check back later or contact support.",
    color   : "#ef4444",
    icon    : Ban,
    tone    : "blocked",
  },
  LOCATION_RESTRICTED       : NOT_HERE,
  DESTINATION_NOT_OPEN      : NOT_HERE,
  ARRANGEMENT_NOT_AVAILABLE : NOT_HERE,
  EXTERNAL_DELIVERY_DISABLED: NOT_HERE,
}

export function placementMeta(p: MerchantPlacement): PlacementMeta {
  if (p.allowed) return ALLOWED
  const first = p.reasons[0]
  return first ? REFUSAL[first] : NOT_HERE
}

/** Shown when the Go backend can't answer: the save would be refused too (503). */
export const PLACEMENT_UNAVAILABLE: PlacementMeta = {
  headline: "We can't check this location right now",
  detail  : "Please try again in a moment. You won't be able to save until the location can be checked.",
  color   : "#f59e0b",
  icon    : Clock,
  tone    : "neutral",
}
