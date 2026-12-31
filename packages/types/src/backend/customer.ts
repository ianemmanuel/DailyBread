//* src/backend/customer.ts
//! NEVER import this file in frontend apps — it depends on Express types.

import type { Request } from "express"
import type { CustomerAccount } from "../domain/customer"

export type {
  CustomerAccount,
  CustomerSessionData,
  CustomerMarket,
  CustomerMarketsResult,
  SelectCustomerMarketRequest,
  CustomerAddress,
  UpsertCustomerAddressRequest,
  Serviceability,
  LocatedPoint,
  CustomerAddressMarket,
  Market,
  MarketCity,
  MarketsResult,
  CityMarket,
  CustomerCuisine,
  CustomerCuisinesResult,
  CustomerCuisineDetail,
  CustomerCurrency,
  PriceBreakdown,
  DeliveryEstimate,
  DiscoveryOutlet,
  DiscoveryOffer,
  DiscoveryFilters,
  DiscoveryResult,
  CityDiscoveryResult,
  StorefrontOption,
  StorefrontModifierGroup,
  StorefrontMenuItem,
  MenuImage,
  StorefrontSection,
  StorefrontHours,
  Storefront,
  StorefrontDelivery,
  MealOutletRef,
  MealDelivery,
  DiscoveryMeal,
  MealCuisineFacet,
  MealDiscoveryFilters,
  MealDiscoveryResult,
  CityMealDiscoveryResult,
  MealDetail,
  MenuAllergen,
  StorefrontPartItem,
  StorefrontPart,
  StorefrontMenu,
  QuotePartRequest,
  QuoteLineRequest,
  SelectionQuoteRequest,
  QuoteProblem,
  QuotedChoice,
  QuotedPart,
  QuotedLine,
  QuoteTotals,
  SelectionQuote,
} from "../domain/customer"

export {
  ConsumerStatus,
  ServiceabilityStatus,
  DiscoverySort,
  MenuItemUnavailableReason,
  QuoteProblemCode,
  QuoteReview,
} from "../enums/customer"

/** After verifyCustomerToken — identity only, no database read yet. */
export interface AuthenticatedCustomerRequest extends Request {
  customerClerkUserId: string
}

/** After loadCustomerContext: `customer` is always present, and ACTIVE. Only who
 *  they are: the profile is the Go backend's. */
export interface CustomerRequest extends Request {
  customer: Pick<CustomerAccount, "id">
}
