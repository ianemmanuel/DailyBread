import { z } from "zod"
import { GEOGRAPHY_REASON_CODES } from "@repo/types/backend"
import { askGo, GO_INTERNAL_TIMEOUT_MS, type GoInternalConfig, type GoUnavailableCause } from "@/lib/go/internal"

/*
 * The Express backend's ONLY way to a geography decision (geography slice 8).
 *
 * The Go backend is the only evaluator of the geography rules (Go ADR-0003
 * §5, §13). While both backends run, Express asks it over the internal routes
 * `POST {GO_INTERNAL_URL}/internal/v1/geography/*`, authenticated by
 * `X-Internal-Secret` (Go ADR-0003 §6, the one recorded exception to "no
 * internal HTTP"). GO_INTERNAL_URL is Go itself, never the gateway, which
 * does not route /internal.
 *
 * FAILS CLOSED. Missing configuration, a timeout, a network error, a non-2xx
 * answer or a body that does not match the contract all throw
 * GeographyUnavailableError. This module never manufactures a decision — no
 * default "allowed", no cache, no retry, no rule logic of its own: a caller
 * that cannot get Go's answer must refuse or report the check as unavailable.
 *
 * Callers: the customer module (the point of a saved address, and the listed
 * markets), the meal module's outlet clocks, and marketing.
 */

export const GEOGRAPHY_TIMEOUT_MS = GO_INTERNAL_TIMEOUT_MS
/** Go refuses a larger batch (`MaxBatch`). */
export const GEOGRAPHY_MAX_BATCH = 200

export type GeographyUnavailableCause = GoUnavailableCause

/** The decision could not be obtained. Never treat it as allowed. */
export class GeographyUnavailableError extends Error {
  readonly reason: GeographyUnavailableCause
  readonly status?: number
  constructor(reason: GeographyUnavailableCause, message: string, status?: number) {
    super(message)
    this.name   = "GeographyUnavailableError"
    this.reason = reason
    this.status = status
    Object.setPrototypeOf(this, GeographyUnavailableError.prototype)
  }
}

// ---- the contract (Go ADR-0003 §13), validated on every response --------------

const reasonCode = z.enum(GEOGRAPHY_REASON_CODES)

const decisionShape = z.object({
  allowed: z.boolean(),
  reasons: z.array(reasonCode),
})
const consistent = (d: { allowed: boolean; reasons: unknown[] }) => d.allowed === (d.reasons.length === 0)
const decision = decisionShape.strict().refine(consistent, "allowed must be true exactly when reasons is empty")

const placement = z.object({
  countryId        : z.string().nullable(),
  marketplaceAreaId: z.string().nullable(),
  areaPublicName   : z.string().nullable(),
  areaSlug         : z.string().nullable(),
  timezone         : z.string().nullable(),
  operationalZoneId: z.string().nullable(),
  zonePublicName   : z.string().nullable(),
  zoneState        : z.enum(["DRAFT", "ACTIVE", "RETIRED"]).nullable(),
}).strict()

/** Since slice 9 a capability carries Go's reasons, so no caller re-derives
 *  them from the flags: effective exactly when reasons is empty. */
const capabilityState = z.object({
  configured: z.boolean(),
  activated : z.boolean(),
  restricted: z.boolean(),
  effective : z.boolean(),
  reasons   : z.array(reasonCode),
}).strict().refine((s) => s.effective === (s.reasons.length === 0), "effective must be true exactly when reasons is empty")

const registrationResult = decisionShape.extend({ placement }).strict()
  .refine(consistent, "allowed must be true exactly when reasons is empty")

const pointPolicyResponse = z.object({
  results: z.array(z.object({
    placement,
    capabilities: z.object({
      registration    : capabilityState,
      ordering        : capabilityState,
      platformDelivery: capabilityState,
      merchantDelivery: capabilityState,
      pickup          : capabilityState,
      mealPlans       : capabilityState,
    }).strict(),
    destinationEligibility: decision.nullable(),
  }).strict()),
}).strict()

/** A listed market as Customer Management keys a customer's chosen markets
 *  (ConsumerMarket) by it: the area id, slug, public name and country. */
const listedMarket = z.object({
  id       : z.string(),
  slug     : z.string(),
  name     : z.string(),
  countryId: z.string(),
}).strict()

const marketsResponse = z.object({ markets: z.array(listedMarket) }).strict()

export type GeographyPlacement = z.infer<typeof placement>
export type GeographyCapabilityState = z.infer<typeof capabilityState>
export type RegistrationEligibility = z.infer<typeof registrationResult>
export type PointPolicyResult = z.infer<typeof pointPolicyResponse>["results"][number]
export type GeographyListedMarket = z.infer<typeof listedMarket>

export interface Point { latitude: number; longitude: number }

// ---- the client --------------------------------------------------------------

export type GeographyClientConfig = GoInternalConfig

export interface GeographyClient {
  registrationEligibility(input: { countryId: string; point: Point; at?: Date }): Promise<RegistrationEligibility>
  /** Results in the order of `points`. */
  pointPolicy(input: { points: Point[]; at?: Date }): Promise<PointPolicyResult[]>
  /** Every LISTED market (a public read): what a customer can choose. */
  markets(): Promise<GeographyListedMarket[]>
}

export function createGeographyClient(config: GeographyClientConfig): GeographyClient {
  const call = <T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> =>
    askGo(config, GeographyUnavailableError, `Geography ${path}`, `geography/${path}`, body, schema)

  /** A batch whose results do not line up with its inputs is malformed. */
  function sameLength(path: string, got: number, want: number) {
    if (got !== want) {
      throw new GeographyUnavailableError("MALFORMED_RESPONSE", `Geography ${path} answered ${got} results for ${want} inputs`)
    }
  }

  const at = (d?: Date) => (d ? { at: d.toISOString() } : {})

  return {
    registrationEligibility: ({ countryId, point, at: when }) =>
      call("registration-eligibility", { countryId, point: pointBody(point), ...at(when) }, registrationResult),

    async pointPolicy({ points, at: when }) {
      const { results } = await call("point-policy", { points: points.map(pointBody), ...at(when) }, pointPolicyResponse)
      sameLength("point-policy", results.length, points.length)
      return results
    },

    async markets() {
      const { markets } = await call("markets", {}, marketsResponse)
      return markets
    },
  }
}

/** Exactly the two fields Go accepts (it refuses unknown keys). */
function pointBody(p: Point): Point {
  return { latitude: p.latitude, longitude: p.longitude }
}
