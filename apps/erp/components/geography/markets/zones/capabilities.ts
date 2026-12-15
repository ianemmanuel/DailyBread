import type { OperationalZoneCapabilities } from "@repo/types/admin-app"

/** The five operating capabilities of a zone (registration is the area's). */
export const CAPABILITY_LABELS: Record<keyof OperationalZoneCapabilities, string> = {
  orderingEnabled        : "Ordering",
  platformDeliveryEnabled: "Platform delivery",
  merchantDeliveryEnabled: "Merchant delivery",
  pickupEnabled          : "Pickup",
  mealPlansEnabled       : "Meal plans",
}

export const CAPABILITY_HELP: Record<keyof OperationalZoneCapabilities, string> = {
  orderingEnabled        : "Outlets in this zone may take orders, and customers located in it may order. The others only apply where this is on.",
  platformDeliveryEnabled: "DailyBread couriers may deliver for outlets in this zone.",
  merchantDeliveryEnabled: "Outlets in this zone may deliver themselves.",
  pickupEnabled          : "Customers may collect from outlets in this zone.",
  mealPlansEnabled       : "Outlets in this zone may offer meal plans.",
}

/**
 * ADR-0003 §5.2, rule 4: a draft or deactivated zone stops orders to ground
 * that would accept them if no zone were drawn there.
 */
export const NOT_ACTIVE_WARNING =
  "While this zone is not active, customers cannot order to its ground, even though they could if no zone were drawn there."
