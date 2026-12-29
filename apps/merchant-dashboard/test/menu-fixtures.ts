import type { LibraryGroup, MenuContext, MenuItem } from "@/lib/queries/menu"

/** Catalogue fixtures, in the exact shape the Go backend serves. */
export const KES = { code: "KES", symbol: "KSh", minorUnitDigits: 2 }

const review = { reviewStatus: "AUTO_APPROVED" as const, flagReasons: [], rejectionReason: null }
const T0 = "2026-12-01T08:00:00.000Z"

export const context: MenuContext = {
  currency: KES,
  outlets: [
    { id: "o1", name: "Westlands", address: "1 Road", status: "ACTIVE", timezone: "Africa/Nairobi" },
    { id: "o2", name: "Karen", address: "2 Road", status: "ACTIVE", timezone: "Africa/Nairobi" },
  ],
  sections: [{ id: "s1", name: "Mains" }],
  types: [{ id: "t1", name: "Meal" }],
  cuisines: [], dietaryTags: [], dishTypes: [],
  allergens: [{ id: "milk", name: "Milk" }, { id: "nuts", name: "Nuts" }],
  capabilities: { author: true, soldOut: true, soldOutEverywhere: true },
  limits: {
    images: 6, cuisines: 3, dietaryTags: 6, dishTypes: 3, groupsPerItem: 10, choicesPerGroup: 30, name: 80, description: 500, portionSize: 60,
    ingredients: 1000, prepTimeMinutes: 240, groupName: 60, groupDescription: 200, choiceName: 60, addOnName: 60,
    addOnDescription: 200, sectionName: 60, priceMinor: 100_000_000,
    slotsPerCombo: 10, itemsPerSlot: 30, slotName: 60, menuName: 60, menuDescription: 300, menuItems: 200, menuWindows: 50, menuDates: 60,
  },
}

export const size: LibraryGroup = {
  id: "g1", name: "Size", description: null, kind: "VARIANT", minSelect: 1, maxSelect: 1, required: true, ...review,
  choices: [
    { id: "c1", name: "Regular", priceMinor: 0, groupPriceMinor: null, isAvailable: true, addOn: null },
    { id: "c2", name: "Large", priceMinor: 5000, groupPriceMinor: null, isAvailable: true, addOn: null },
  ],
  usedBy: [{ id: "i1", name: "Biryani", status: "ACTIVE" }, { id: "i2", name: "Pilau", status: "ACTIVE" }],
  createdAt: T0, updatedAt: T0,
}

export const toppings: LibraryGroup = {
  id: "g2", name: "Toppings", description: null, kind: "ADD_ON", minSelect: 0, maxSelect: 2, required: false, ...review,
  choices: [
    { id: "c3", name: "Extra cheese", priceMinor: 8000, groupPriceMinor: 8000, isAvailable: true,
      addOn: { id: "a1", priceMinor: 10000, archived: false, reviewStatus: "AUTO_APPROVED", withheld: false } },
    { id: "c4", name: "Bacon", priceMinor: 12000, groupPriceMinor: null, isAvailable: true,
      addOn: { id: "a2", priceMinor: 12000, archived: false, reviewStatus: "FLAGGED", withheld: true } },
  ],
  usedBy: [], createdAt: T0, updatedAt: T0,
}

export const item: MenuItem = {
  id: "i1", name: "Biryani", description: "Slow-cooked", portionSize: null, ingredients: "Rice", prepTimeMinutes: 20, basePriceMinor: 125000,
  position: 0, status: "ACTIVE", adminStatus: "ACTIVE", isCombo: false, slots: [], pendingChange: null, ...review,
  type: { id: "t1", name: "Meal", withdrawn: false }, section: { id: "s1", name: "Mains" },
  allergens: [{ id: "milk", name: "Milk", presence: "CONTAINS" }], cuisines: [], dietaryTags: [], dishTypes: [], images: [], mainImageUrl: null,
  groups: [size],
  offerings: [{ id: "of1", outletId: "o1", outletName: "Westlands", price: { mode: "EXACT", amountMinor: 130000 }, listPriceMinor: 130000,
    isAvailable: true, soldOutUntil: null, missing: [], sectionId: null, adminStatus: "ACTIVE", pendingChange: null, blockers: [], serving: { now: true, until: null, nextAt: null } }],
  createdAt: T0, updatedAt: T0,
}

export const drink: MenuItem = { ...item, id: "i3", name: "Soda", basePriceMinor: 10000, groups: [], offerings: [] }

export const combo: MenuItem = {
  ...item, id: "i4", name: "Lunch deal", isCombo: true, groups: [],
  slots: [{ id: "sl1", name: "Drink", required: true, items: [{ itemId: "i3", name: "Soda", status: "ACTIVE", upchargeMinor: 2000 }] }],
}
