import type { MenuAllergen } from "@repo/types/customer-app"

/*
 * What may be said about allergens: only what the merchant declared. Null was
 * never declared, and must not read as "none" (principle 11: a customer acts on
 * this). An empty list is the merchant saying none of the listed ones are in it.
 */
export type AllergenNotice =
  | { kind: "undeclared" }
  | { kind: "none" }
  | { kind: "listed"; contains: string[]; mayContain: string[] }

export function allergenNotice(allergens: readonly MenuAllergen[] | null): AllergenNotice {
  if (allergens === null) return { kind: "undeclared" }
  if (allergens.length === 0) return { kind: "none" }
  const names = (presence: MenuAllergen["presence"]) => allergens.filter((a) => a.presence === presence).map((a) => a.name)
  return { kind: "listed", contains: names("CONTAINS"), mayContain: names("MAY_CONTAIN") }
}

/** The short form, beside a choice: what is declared, or null when there is
 *  nothing to list. The page's own notice covers what was not declared. */
export function allergenLine(allergens: readonly MenuAllergen[] | null): string | null {
  const notice = allergenNotice(allergens)
  if (notice.kind !== "listed") return null
  return [
    notice.contains.length > 0 && `Contains ${notice.contains.join(", ")}`,
    notice.mayContain.length > 0 && `May contain ${notice.mayContain.join(", ")}`,
  ].filter(Boolean).join(". ")
}
