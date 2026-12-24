import { z } from "zod"

/*
 * One call to the Go backend's internal API (`POST {GO_INTERNAL_URL}/internal/v1/…`,
 * `X-Internal-Secret`): the recorded exception to "no internal HTTP" while
 * Express and Go both run (Go ADR-0003 §6). GO_INTERNAL_URL is Go itself, never
 * the gateway, which does not route /internal.
 *
 * FAILS CLOSED. Missing configuration, a timeout, a network error, a non-2xx
 * answer or a body outside the contract all throw the caller's own "unavailable"
 * error. No default answer, no cache, no retry.
 */

export type GoUnavailableCause =
  | "NOT_CONFIGURED" | "TIMEOUT" | "NETWORK" | "HTTP_STATUS" | "MALFORMED_RESPONSE"

export interface GoInternalConfig {
  /** The Go backend's own origin (GO_INTERNAL_URL). */
  baseUrl?: string
  /** INTERNAL_API_SECRET. */
  secret?: string
  fetch?: typeof fetch
  timeoutMs?: number
}

export const GO_INTERNAL_TIMEOUT_MS = 2_000

/** The module's own error, so a caller can tell whose answer is missing. */
export type UnavailableError = new (reason: GoUnavailableCause, message: string, status?: number) => Error

/** The Express envelope Go answers in. */
const envelope = <T extends z.ZodTypeAny>(data: T) => z.object({ status: z.literal("success"), data })

/** `what` names the question in errors; `path` follows /internal/v1/. */
export async function askGo<T>(
  config: GoInternalConfig, Unavailable: UnavailableError, what: string, path: string, body: unknown, schema: z.ZodType<T>,
): Promise<T> {
  const doFetch   = config.fetch ?? globalThis.fetch
  const timeoutMs = config.timeoutMs ?? GO_INTERNAL_TIMEOUT_MS
  if (!config.baseUrl || !config.secret) {
    throw new Unavailable("NOT_CONFIGURED", `${what} is not configured (GO_INTERNAL_URL, INTERNAL_API_SECRET)`)
  }
  const failed = (err: unknown, reason: GoUnavailableCause, message: string) => {
    const name = (err as { name?: string } | null)?.name
    return name === "TimeoutError" || name === "AbortError"
      ? new Unavailable("TIMEOUT", `${what} timed out after ${timeoutMs} ms`)
      : new Unavailable(reason, message)
  }

  let res: Response
  try {
    res = await doFetch(`${config.baseUrl.replace(/\/+$/, "")}/internal/v1/${path}`, {
      method  : "POST",
      headers : { "Content-Type": "application/json", "X-Internal-Secret": config.secret },
      body    : JSON.stringify(body),
      signal  : AbortSignal.timeout(timeoutMs),
      redirect: "error",
    })
  } catch (err) {
    throw failed(err, "NETWORK", `${what} could not be reached`)
  }

  if (!res.ok) {
    // The body is not read into the error: it is Go's, and the caller needs
    // only "unavailable".
    await res.body?.cancel().catch(() => undefined)
    throw new Unavailable("HTTP_STATUS", `${what} answered ${res.status}`, res.status)
  }

  let json: unknown
  try {
    json = await res.json()
  } catch (err) {
    throw failed(err, "MALFORMED_RESPONSE", `${what} answered a body that is not JSON`)
  }
  const parsed = envelope(schema).safeParse(json)
  if (!parsed.success) throw new Unavailable("MALFORMED_RESPONSE", `${what} answered outside the contract`)
  return parsed.data.data as T
}
