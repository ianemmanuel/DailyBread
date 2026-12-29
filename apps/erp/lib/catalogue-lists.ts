/** The lists the catalogue is described with, by their name in the API. */
export const CATALOGUE_LISTS = ["item-types", "dish-types", "allergens", "cuisines", "dietary-tags"] as const

export type CatalogueList = (typeof CATALOGUE_LISTS)[number]

export const isCatalogueList = (kind: string): kind is CatalogueList => (CATALOGUE_LISTS as readonly string[]).includes(kind)

/** Those each country chooses from. */
export const isOfferedList = (kind: string) => kind === "cuisines" || kind === "dietary-tags"
