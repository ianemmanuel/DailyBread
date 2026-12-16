import { prisma } from "@repo/db"
import { ApiError } from "@/errors/ApiError"
import { HttpStatus } from "@/constants/httpStatus"
import type { CustomerMarketsResult } from "@repo/types/backend"
import { loadAddressBook } from "./customer.address.service"
import { listedMarkets } from "./customer.geography"

/*
 * The customer's markets — "Your cities" in the city picker, and the default
 * market that signing in lands on. A market is a listed MarketplaceArea (Go
 * ADR-0003 decision 1); "city" is only the customer-facing word.
 *
 * Choosing a market is a real, durable fact about the customer (unlike which
 * ADDRESS is selected right now, which is per device and lives in a cookie).
 * It is what lets someone who picked Nairobi last week sign in on a new laptop
 * and land in Nairobi, before they have saved any address at all.
 */

/**
 * Record that the customer chose this market, and optionally make it their
 * default market.
 *
 * Selecting NEVER makes a market the default by itself — that is only ever an
 * explicit request. Without one, the default falls back to the most recently
 * selected market (customer.markets.ts), which is the right landing page
 * without pretending the customer made a choice they did not make.
 *
 * Only a listed market can be chosen: the slug is resolved against
 * Geography's market list — the same list `/city` offers and `/city/[slug]`
 * opens — so a market switched off for customers is a 404 exactly like one
 * that never existed (principle 6). Geography unavailable is 503, never a
 * write.
 */
export async function selectMarket(
  customerId: string,
  slug      : string,
  input     : { isDefault: boolean },
): Promise<CustomerMarketsResult> {
  const market = (await listedMarkets()).find((m) => m.slug === slug)
  if (!market) throw new ApiError(HttpStatus.NOT_FOUND, "Market not found.", "MARKET_NOT_FOUND")
  const marketplaceAreaId = market.id

  await prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.consumerMarket.updateMany({
        where: { consumerAccountId: customerId, isDefault: true, marketplaceAreaId: { not: marketplaceAreaId } },
        data : { isDefault: false },
      })
    }
    await tx.consumerMarket.upsert({
      where : { consumerAccountId_marketplaceAreaId: { consumerAccountId: customerId, marketplaceAreaId } },
      create: { consumerAccountId: customerId, marketplaceAreaId, isDefault: input.isDefault },
      update: { lastSelectedAt: new Date(), ...(input.isDefault ? { isDefault: true } : {}) },
    })
  })

  const { markets, defaultMarketSlug } = await loadAddressBook(customerId)
  return { markets, defaultMarketSlug }
}
