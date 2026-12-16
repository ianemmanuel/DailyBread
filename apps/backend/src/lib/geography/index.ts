import { env } from "@/env"
import { createGeographyClient } from "./client"

export {
  GeographyUnavailableError,
  GEOGRAPHY_MAX_BATCH,
  GEOGRAPHY_TIMEOUT_MS,
  type GeographyClient,
  type GeographyUnavailableCause,
  type RegistrationEligibility,
  type PointPolicyResult,
  type DeliveryPolicyResult,
  type GeographyPlacement,
  type GeographyCapabilityState,
  type GeographyMarket,
  type GeographyListedMarket,
} from "./client"

/** The Go backend's geography evaluation (fails closed; see client.ts). */
export const geography = createGeographyClient({ baseUrl: env.GO_INTERNAL_URL, secret: env.INTERNAL_API_SECRET })
