import { prisma } from '../../index'
import { MERCHANT_TYPES } from './data/merchant-types.data'

/*
 * Idempotent — status is deliberately left untouched on update, same
 * reasoning as countries.seed.ts: re-running the seed must not silently
 * re-activate a merchant type an admin deliberately suspended.
 */
export async function seedMerchantTypes(): Promise<number> {
  for (const merchantType of MERCHANT_TYPES) {
    await prisma.merchantType.upsert({
      where : { name: merchantType.name },
      update: { description: merchantType.description, slug: merchantType.slug },
      create: { name: merchantType.name, slug: merchantType.slug, description: merchantType.description },
    })
  }

  return MERCHANT_TYPES.length
}
