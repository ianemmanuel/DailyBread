import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * Menu & Catalogue guard (Go backend docs/menu/PLAN.md 8.4 and 21): the Go backend
 * is the ONLY writer of the catalogue, of the cuisines, dietary tags and dish types
 * it is described with, and of the reasons for admins' decisions. No source under
 * apps/backend/src or packages/database/src, seeds included, may write its tables,
 * through Prisma or raw SQL, or read MenuItem.isArchived, which `status` replaced.
 * Express READS items where offers and tax categories are written. Unit tests are
 * exempt.
 */

const TABLES = ["MenuItem", "MenuItemImage", "Meal", "MenuSection", "ModifierGroup", "ModifierOption", "MenuItemModifierGroup",
  "MenuItemCuisine", "MenuItemDietaryTag", "MealEscalation", "AddOn", "MenuItemType", "Allergen", "MenuItemAllergen", "AddOnAllergen",
  "AllergenCountry", "CountryAllergenReview",
  "OutletSection", "OutletCatalogue", "OutletChoiceSoldOut", "OutletAddOnSoldOut", "ComboSlot", "ComboSlotItem", "CatalogueMenu", "CatalogueMenuItem",
  "CatalogueMenuOutlet", "CatalogueMenuWindow", "CatalogueMenuDate", "CatalogueScheduledChange",
  // Since Part 4, with the seeds that wrote the first five.
  "Cuisine", "CuisineCountry", "DietaryTag", "DietaryTagCountry", "AdminActionReason", "DishType", "MenuItemDishType",
  // The menus those replaced: kept as they were until their removal is approved.
  "Menu", "MenuMeal"]
const MODELS = TABLES.map((t) => t[0]!.toLowerCase() + t.slice(1))
const WRITE_METHODS = ["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]

const prismaWrite = new RegExp(`\\.(${MODELS.join("|")})\\s*\\.\\s*(${WRITE_METHODS.join("|")})\\s*\\(`, "g")
const rawWrite = new RegExp(`(INSERT\\s+INTO|UPDATE|DELETE\\s+FROM)\\s+\\\\?"(${TABLES.join("|")})\\\\?"`, "gi")
const archivedRead = /isArchived\s*:\s*(true|false|\{)|\.isArchived\b/g

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..", "..", "..")
const ROOTS = ["apps/backend/src", "packages/database/src"]

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return e.name === "node_modules" || e.name === "generated" ? [] : sources(p)
    return /\.(ts|tsx|mts|js|mjs|sql)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : []
  })
}

function offencesIn(src: string): string[] {
  return [
    ...[...src.matchAll(prismaWrite)].map((m) => `prisma ${m[1]}.${m[2]}`),
    ...[...src.matchAll(rawWrite)].map((m) => `SQL ${m[1]!.toUpperCase()} "${m[2]}"`),
    ...[...src.matchAll(archivedRead)].map((m) => `reads ${m[0]}`),
  ]
}

describe("the catalogue is the Go backend's to write", () => {
  const files = ROOTS.flatMap((r) => sources(join(repoRoot, r)))
  const rel = (p: string) => relative(repoRoot, p).split(sep).join("/")

  it("walks both roots", () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((f) => rel(f).startsWith("packages/database/src/"))).toBe(true)
  })

  it("no Express or packages/database source writes it, or reads isArchived", () => {
    const offenders = files.flatMap((f) => offencesIn(readFileSync(f, "utf8")).map((o) => `${rel(f)}: ${o}`))
    expect(offenders).toEqual([])
  })

  it("would catch one", () => {
    const table = "MenuItem"
    expect(offencesIn(`await tx.menuItem\n  .updateMany({})`)).toEqual(["prisma menuItem.updateMany"])
    expect(offencesIn(`UPDATE "${table}" SET x = 1`)).toEqual([`SQL UPDATE "${table}"`])
    expect(offencesIn(`where: { isArchived: false }`)).toHaveLength(1)
    expect(offencesIn(`prisma.menuMeal.deleteMany({})`)).toEqual(["prisma menuMeal.deleteMany"])
    expect(offencesIn(`prisma.menuItemThing.deleteMany({})`)).toEqual([])
    expect(offencesIn(`isArchived : item.status === MenuItemStatus.ARCHIVED`)).toEqual([])
  })
})
