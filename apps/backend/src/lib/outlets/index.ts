import { prisma } from "@repo/db"
import { env } from "@/env"
import { ApiError } from "@/errors/ApiError"
import { logger } from "@/lib/pino/logger"
import {
  createOutletsClient, OutletsUnavailableError, OUTLETS_MAX_BATCH, type OfferedOutlet, type OutletsQuestion,
} from "./client"

export { type OfferedOutlet, type OutletBox } from "./client"

/** Merchant Management's answer for customers (fails closed; see client.ts). */
const outlets = createOutletsClient({ baseUrl: env.GO_INTERNAL_URL, secret: env.INTERNAL_API_SECRET })

const log = logger.child({ module: "outlets" })

export const OUTLETS_UNAVAILABLE_MESSAGE = "We can't check which places are open right now. Please try again in a moment."

/** The outlets a customer may be offered in answer to one question; Go
 *  unreachable is the 503 every route gives, never "none". */
export async function askOutlets(question: OutletsQuestion): Promise<OfferedOutlet[]> {
  try {
    const { outlets: found, truncated } = await outlets.offered(question)
    if (truncated) {
      log.warn({ count: found.length }, "Outlet scan cap hit — this area has outgrown one answer and wants paging in Go")
    }
    return found
  } catch (err) {
    if (err instanceof OutletsUnavailableError) {
      log.warn({ reason: err.reason, status: err.status }, "Outlet trading unavailable")
      throw new ApiError(503, OUTLETS_UNAVAILABLE_MESSAGE, "OUTLETS_UNAVAILABLE")
    }
    throw err
  }
}

/** Of these outlets, those a customer may be offered. */
export async function offeredOutlets(outletIds: readonly string[], now: Date = new Date()): Promise<OfferedOutlet[]> {
  const ids = [...new Set(outletIds)]
  const batches: string[][] = []
  for (let i = 0; i < ids.length; i += OUTLETS_MAX_BATCH) batches.push(ids.slice(i, i + OUTLETS_MAX_BATCH))
  return (await Promise.all(batches.map((outletIds) => askOutlets({ outletIds, at: now })))).flat()
}

/** Of these merchants, those selling now: at least one of its outlets may trade.
 *  There is no merchant-wide switch (merchant PLAN 4.10). */
export async function sellingMerchants(merchantIds: readonly string[], now: Date = new Date()): Promise<Set<string>> {
  if (merchantIds.length === 0) return new Set()
  const rows = await prisma.outlet.findMany({
    where : { merchantId: { in: [...new Set(merchantIds)] }, deletedAt: null },
    select: { id: true },
  })
  return new Set((await offeredOutlets(rows.map((r) => r.id), now)).map((o) => o.merchantId))
}
