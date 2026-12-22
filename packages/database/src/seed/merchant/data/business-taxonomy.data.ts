/**
 * Business categories (customer discovery) and outlet operating formats (how an
 * outlet operates), merchant PLAN G-6. Global definitions only: which countries
 * offer a category or format (BusinessCategoryCountry / OperatingFormatCountry)
 * is not seeded, same convention as the food taxonomy beside this file.
 * These are NOT merchant types (the nature of the business) nor dietary tags.
 * Admin CRUD for them is deferred (backend docs/merchant/PLAN.md).
 */
export interface TaxonomySeedRow { code: string; name: string; slug: string; description: string }

export const BUSINESS_CATEGORIES: TaxonomySeedRow[] = [
  { code: "RESTAURANTS",     name: "Restaurants",         slug: "restaurants",     description: "Sit-down and general restaurants" },
  { code: "FAST_FOOD",       name: "Fast food",           slug: "fast-food",       description: "Quick-service meals" },
  { code: "CAFES",           name: "Cafés and coffee",    slug: "cafes-coffee",    description: "Coffee, tea and light bites" },
  { code: "BAKERIES",        name: "Bakeries and pastries", slug: "bakeries",      description: "Bread, pastries and baked goods" },
  { code: "DESSERTS",        name: "Desserts and sweets", slug: "desserts",        description: "Cakes, ice cream and sweets" },
  { code: "HEALTHY",         name: "Healthy",             slug: "healthy",         description: "Salads, bowls and lighter meals" },
  { code: "STREET_FOOD",     name: "Street food",         slug: "street-food",     description: "Street-style and local snacks" },
  { code: "JUICE_SMOOTHIES", name: "Juice and smoothies", slug: "juice-smoothies", description: "Fresh juices and smoothies" },
  { code: "CATERING",        name: "Catering",            slug: "catering",        description: "Group and office catering" },
  { code: "GROCERY_MEALS",   name: "Prepared meals",      slug: "prepared-meals",  description: "Ready-to-heat and meal-prep" },
]

export const OPERATING_FORMATS: Omit<TaxonomySeedRow, "slug">[] = [
  { code: "DINE_IN",       name: "Dine-in and takeaway", description: "Customers can eat on site and order for delivery" },
  { code: "TAKEAWAY_ONLY", name: "Takeaway only",        description: "No seating; pickup and delivery" },
  { code: "CLOUD_KITCHEN", name: "Cloud kitchen",        description: "Delivery-only kitchen with no public storefront" },
  { code: "FOOD_TRUCK",    name: "Food truck",           description: "Mobile or fixed-pitch vehicle" },
  { code: "KIOSK",         name: "Kiosk or stall",       description: "Small counter or market stall" },
]
