import { z } from "zod"
import { env } from "@/env"
import { ApiError } from "@/errors/ApiError"
import { askGo, type GoInternalConfig, type GoUnavailableCause } from "@/lib/go/internal"
import { logger } from "@/lib/pino/logger"

/*
 * Which merchants sell now: at least one of their outlets may trade. The Go
 * backend decides (POST /internal/v1/merchants/selling); this only asks. There is
 * no merchant-wide switch to read instead (merchant PLAN 4.10).
 *
 * Only for the pages where offers are written, which say that an offer of a
 * merchant that sells nowhere waits. What a customer is offered, and pays, is the
 * Go backend's altogether (its docs/storefront.md). It goes with those pages.
 *
 * FAILS CLOSED: Go unreachable is a 503, never "nobody".
 */

/** Go refuses more merchants in one question (`MaxMerchants`). */
export const SELLING_MAX_BATCH = 200

/** The answer could not be obtained. Never treat it as "none". */
export class SellingUnavailableError extends Error {
  readonly reason: GoUnavailableCause
  readonly status?: number
  constructor(reason: GoUnavailableCause, message: string, status?: number) {
    super(message)
    this.name   = "SellingUnavailableError"
    this.reason = reason
    this.status = status
    Object.setPrototypeOf(this, SellingUnavailableError.prototype)
  }
}

const answer = z.object({ merchantIds: z.array(z.string()) }).strict()
const log = logger.child({ module: "selling" })

export async function askSelling(config: GoInternalConfig, merchantIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set(merchantIds)]
  const found = new Set<string>()
  for (let i = 0; i < ids.length; i += SELLING_MAX_BATCH) {
    const batch = await askGo(config, SellingUnavailableError, "Selling merchants", "merchants/selling",
      { merchantIds: ids.slice(i, i + SELLING_MAX_BATCH) }, answer)
    for (const id of batch.merchantIds) found.add(id)
  }
  return found
}

/** Of these merchants, those that sell now. */
export async function sellingMerchants(merchantIds: readonly string[]): Promise<Set<string>> {
  try {
    return await askSelling({ baseUrl: env.GO_INTERNAL_URL, secret: env.INTERNAL_API_SECRET }, merchantIds)
  } catch (err) {
    if (err instanceof SellingUnavailableError) {
      log.warn({ reason: err.reason, status: err.status }, "Selling merchants unavailable")
      throw new ApiError(503, "We can't check which places are open right now. Please try again in a moment.", "OUTLETS_UNAVAILABLE")
    }
    throw err
  }
}
