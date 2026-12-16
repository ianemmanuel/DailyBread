import type { ServiceabilityStatus } from "@repo/types/customer-app"

/*
 * What each geography answer means, in words a customer reads.
 *
 * The backend returns a CODE (Geography's, ADR-0003) and the storefront owns
 * the wording — the same split MerchantGoLiveBlocker makes on the merchant
 * side. One code, one meaning, and the copy can be rewritten without touching
 * a service.
 *
 * LOCATION_RESTRICTED is deliberately generic (decision 16): a restriction's
 * category or reason is never sent, so the copy never guesses at one.
 * "Eligible" is Geography allowing orders to the point, not a promise that a
 * kitchen reaches it — the feed is that answer, so the copy says "kitchens
 * nearby", not "we deliver here".
 */
export const SERVICEABILITY_COPY: Record<
  ServiceabilityStatus,
  { title: string; body: string }
> = {
  ELIGIBLE: {
    title: "This spot is in our area",
    body : "You can order here. We'll show you the kitchens that can reach it.",
  },
  OUTSIDE_MARKETPLACE_AREA: {
    title: "We are not here yet",
    body : "This spot is outside every city we currently operate in. Pick a city below to see where we do.",
  },
  COUNTRY_NOT_OPEN: {
    title: "Not open in this country yet",
    body : "We are not taking orders in this country at the moment. It is worth checking again soon.",
  },
  LOCATION_RESTRICTED: {
    title: "Ordering isn't available at this location",
    body : "We can't take orders for this exact spot right now. Try a nearby address.",
  },
  DESTINATION_NOT_OPEN: {
    title: "Not open in this area yet",
    body : "We operate in this city, but this particular area is not taking orders yet. It is worth checking again soon.",
  },
}
