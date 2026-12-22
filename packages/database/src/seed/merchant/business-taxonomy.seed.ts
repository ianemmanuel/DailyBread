import { prisma } from '../../index'
import { BUSINESS_CATEGORIES, OPERATING_FORMATS } from './data/business-taxonomy.data'

/*
 * Idempotent, keyed on the stable `code`. `status` is left untouched on update
 * so a re-run never re-activates an entry an admin withdrew. Per-country
 * enablement is not seeded (see the data file). An existing operating format
 * is never touched: the ERP edits it through the Go backend (merchant PLAN 2.5).
 */
export async function seedBusinessTaxonomy(): Promise<{ categories: number; formats: number }> {
  for (const c of BUSINESS_CATEGORIES) {
    await prisma.businessCategory.upsert({
      where : { code: c.code },
      update: { name: c.name, slug: c.slug, description: c.description },
      create: { code: c.code, name: c.name, slug: c.slug, description: c.description },
    })
  }
  for (const f of OPERATING_FORMATS) {
    await prisma.operatingFormat.upsert({
      where : { code: f.code },
      update: {},
      create: { code: f.code, name: f.name, description: f.description },
    })
  }
  return { categories: BUSINESS_CATEGORIES.length, formats: OPERATING_FORMATS.length }
}
