import { z } from "zod"
import { GEOGRAPHY_REASON_CODES } from "@repo/types/backend"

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
 * Callers since slice 9: the merchant outlet create/update path (registration
 * eligibility) and the outlet go-live and meal-plan readiness (point policy at
 * the outlet's own point). Since slice 10 the customer module: discovery,
 * storefront, cart and the address book (point policy, delivery policy, and
 * one market by slug for city-wide browsing).
 */

export const GEOGRAPHY_TIMEOUT_MS = 2_000
/** Go refuses a larger batch (`MaxBatch`). */
export const GEOGRAPHY_MAX_BATCH = 200

export type GeographyUnavailableCause =
  | "NOT_CONFIGURED" | "TIMEOUT" | "NETWORK" | "HTTP_STATUS" | "MALFORMED_RESPONSE"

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

const deliveryPolicyResponse = z.object({
  results: z.array(z.object({
    ref             : z.string(),
    destination     : decision,
    platformDelivery: decision,
    merchantDelivery: decision,
    pickup          : decision,
  }).strict()),
}).strict()

const marketDetail = z.object({
  city    : z.object({ id: z.string(), name: z.string(), slug: z.string(), timezone: z.string() }).strict(),
  country : z.object({ id: z.string(), name: z.string(), slug: z.string(), code: z.string() }).strict(),
  areas   : z.array(z.string()),
  viewport: z.object({
    center: z.object({ latitude: z.number(), longitude: z.number() }).strict().nullable(),
    bounds: z.object({ north: z.number(), south: z.number(), east: z.number(), west: z.number() }).strict().nullable(),
  }).strict(),
}).strict()

const marketResponse = z.object({ market: marketDetail.nullable() }).strict()

/** A listed market as Customer Management keys a customer's chosen markets
 *  (ConsumerMarket) by it: the area id, slug, public name and country. */
const listedMarket = z.object({
  id       : z.string(),
  slug     : z.string(),
  name     : z.string(),
  countryId: z.string(),
}).strict()

const marketsResponse = z.object({ markets: z.array(listedMarket) }).strict()

/** The Express envelope Go answers in. */
const envelope = <T extends z.ZodTypeAny>(data: T) => z.object({ status: z.literal("success"), data })

export type GeographyPlacement = z.infer<typeof placement>
export type GeographyCapabilityState = z.infer<typeof capabilityState>
export type RegistrationEligibility = z.infer<typeof registrationResult>
export type PointPolicyResult = z.infer<typeof pointPolicyResponse>["results"][number]
export type DeliveryPolicyResult = z.infer<typeof deliveryPolicyResponse>["results"][number]
export type GeographyMarket = z.infer<typeof marketDetail>
export type GeographyListedMarket = z.infer<typeof listedMarket>

export interface Point { latitude: number; longitude: number }

// ---- the client --------------------------------------------------------------

export interface GeographyClientConfig {
  /** The Go backend's own origin (GO_INTERNAL_URL). */
  baseUrl?: string
  /** INTERNAL_API_SECRET. */
  secret?: string
  fetch?: typeof fetch
  timeoutMs?: number
}

export interface GeographyClient {
  registrationEligibility(input: { countryId: string; point: Point; at?: Date }): Promise<RegistrationEligibility>
  /** Results in the order of `points`. */
  pointPolicy(input: { points: Point[]; at?: Date }): Promise<PointPolicyResult[]>
  /** Results in the order of `outlets`; `ref` is echoed back. */
  deliveryPolicy(input: { destination: Point; outlets: { ref: string; point: Point }[]; at?: Date }): Promise<DeliveryPolicyResult[]>
  /** The LISTED market with this slug (a public read), or null. */
  market(input: { slug: string }): Promise<GeographyMarket | null>
  /** Every LISTED market (a public read): what a customer can choose. */
  markets(): Promise<GeographyListedMarket[]>
}

export function createGeographyClient(config: GeographyClientConfig): GeographyClient {
  const doFetch   = config.fetch ?? globalThis.fetch
  const timeoutMs = config.timeoutMs ?? GEOGRAPHY_TIMEOUT_MS

  async function call<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
    if (!config.baseUrl || !config.secret) {
      throw new GeographyUnavailableError("NOT_CONFIGURED", "Geography evaluation is not configured (GO_INTERNAL_URL, INTERNAL_API_SECRET)")
    }
    const url = `${config.baseUrl.replace(/\/+$/, "")}/internal/v1/geography/${path}`

    let res: Response
    try {
      res = await doFetch(url, {
        method  : "POST",
        headers : { "Content-Type": "application/json", "X-Internal-Secret": config.secret },
        body    : JSON.stringify(body),
        signal  : AbortSignal.timeout(timeoutMs),
        redirect: "error",
      })
    } catch (err) {
      const name = (err as { name?: string } | null)?.name
      if (name === "TimeoutError" || name === "AbortError") {
        throw new GeographyUnavailableError("TIMEOUT", `Geography ${path} timed out after ${timeoutMs} ms`)
      }
      throw new GeographyUnavailableError("NETWORK", `Geography ${path} could not be reached`)
    }

    if (!res.ok) {
      // The body is not read into the error: it is Go's, and the caller
      // needs only "unavailable".
      await res.body?.cancel().catch(() => undefined)
      throw new GeographyUnavailableError("HTTP_STATUS", `Geography ${path} answered ${res.status}`, res.status)
    }

    let json: unknown
    try {
      json = await res.json()
    } catch (err) {
      const name = (err as { name?: string } | null)?.name
      if (name === "TimeoutError" || name === "AbortError") {
        throw new GeographyUnavailableError("TIMEOUT", `Geography ${path} timed out after ${timeoutMs} ms`)
      }
      throw new GeographyUnavailableError("MALFORMED_RESPONSE", `Geography ${path} answered a body that is not JSON`)
    }
    const parsed = envelope(schema).safeParse(json)
    if (!parsed.success) {
      throw new GeographyUnavailableError("MALFORMED_RESPONSE", `Geography ${path} answered outside the contract`)
    }
    return parsed.data.data as T
  }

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

    async deliveryPolicy({ destination, outlets, at: when }) {
      const { results } = await call("delivery-policy", {
        destination: pointBody(destination),
        outlets    : outlets.map((o) => ({ ref: o.ref, point: pointBody(o.point) })),
        ...at(when),
      }, deliveryPolicyResponse)
      sameLength("delivery-policy", results.length, outlets.length)
      results.forEach((r, i) => {
        if (r.ref !== outlets[i]!.ref) {
          throw new GeographyUnavailableError("MALFORMED_RESPONSE", "Geography delivery-policy answered results out of order")
        }
      })
      return results
    },

    async market({ slug }) {
      const { market } = await call("market", { slug }, marketResponse)
      return market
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
