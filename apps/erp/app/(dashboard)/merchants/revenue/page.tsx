import { redirect } from "next/navigation"

interface PageProps {
  searchParams: Promise<{ country?: string }>
}

/*
 * Moved into the Finance domain (CLAUDE.md) — /merchants/revenue's content
 * now lives at /finance/merchants (with the cross-country ranking bug
 * fixed there). Kept as a redirect, not deleted, so any existing
 * bookmark/link doesn't 404.
 */
export default async function MerchantRevenueRedirect({ searchParams }: PageProps) {
  const { country } = await searchParams
  redirect(country ? `/finance/merchants?country=${country}` : "/finance/merchants")
}
