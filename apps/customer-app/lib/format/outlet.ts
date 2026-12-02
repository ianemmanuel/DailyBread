/*
 * How a customer is told WHICH place they are looking at.
 *
 * Every outlet payload carries two names, both public:
 *   `name`        — the outlet's own name, unique within its merchant. It is
 *                   what tells two locations of one business apart.
 *   `displayName` — the merchant's storefront name (falls back to the outlet
 *                   name when the merchant set none).
 *
 * Cards used to print `displayName` alone, so two outlets of one merchant —
 * correctly listed twice, each with its own price, hours and reach — looked
 * like duplicate rows. The rule, once, for every surface:
 *
 *   the OUTLET name leads; the business is attribution ("by …"), shown only
 *   when it adds something the outlet name does not already say.
 */
export interface OutletIdentity {
  /** The specific place — always the main identifier. */
  name  : string
  /** The parent business, or null when it would only repeat `name`. */
  merchant: string | null
}

export function outletIdentity(outlet: { name: string; displayName: string }): OutletIdentity {
  const name = outlet.name.trim()
  const merchant = outlet.displayName.trim()
  if (!name) return { name: merchant, merchant: null }
  // "Mama's Kitchen" by "Mama's Kitchen", or "Mama's Kitchen Westlands" by
  // "Mama's Kitchen", say nothing a byline would add.
  const repeats = !merchant || name.toLocaleLowerCase().includes(merchant.toLocaleLowerCase())
  return { name, merchant: repeats ? null : merchant }
}

/** "Westlands · by Mama's Kitchen" — one line, for titles and alt text. */
export function outletLabel(outlet: { name: string; displayName: string }): string {
  const { name, merchant } = outletIdentity(outlet)
  return merchant ? `${name} · by ${merchant}` : name
}
