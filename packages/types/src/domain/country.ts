
import { GeoStatus } from "../enums/geography"
import type { FinancialReadinessReason } from "../enums/finance"
import type { City } from "./city"

/** A city as the country detail lists it: the locality only (geography slice 11). */
export type CountryCity = Pick<City, "id" | "name" | "status" | "latitude" | "longitude">

export interface Country {
  id : string
  name : string
  code : string
  slug : string
  currency : string
  currencySymbol : string | null
  phoneCode : string
  timezones : string[]
  cities : CountryCity[]
  status : GeoStatus
  readyForMerchantOnboarding   : boolean
  merchantOnboardingReadyAt    : string | null
  readyForCustomerOperations : boolean
  customerOperationsReadyAt  : string | null
  //* Whether outlets here need a physical premises inspection — see
  //* OutletInspectionPolicy. Default MEAL_PLAN_ONLY.
  outletInspectionPolicy?    : "NONE" | "MEAL_PLAN_ONLY" | "ALL"
  checklist? : {
    merchantTypeCount: number; documentTypeCount: number
    outboundPaymentMethodCount: number; inboundPaymentMethodCount: number
    //* Authorized, non-retired MarketplaceAreas (a City does not count; decision 11).
    authorizedAreaCount: number
    //* Finance Phase 1B — a country cannot be activated unless it is
    //* financially ready (collection + payout). Folded into readyToActivate.
    financiallyReady: boolean
    financialReadinessReasons: FinancialReadinessReason[]
    readyToActivate: boolean
    //* Someone approved the allergens this country's merchants declare from.
    //* Not part of readyToActivate: it gates opening to customers.
    allergensApproved: boolean
  }
  _count? : { cities: number; merchants: number }
  createdByAdminId: string | null
  createdAt : string
  updatedAt : string
}


export interface UpdateCountryRequest {
  status? : GeoStatus
  currencySymbol?: string
  timezones? : string[]
}

export interface CountrySummaryResult {
  id: string
  name: string
  slug: string
  code: string
  currency: string
  phoneCode: string
  /** IANA zones this country uses. Narrows the city timezone picker. */
  timezones: string[]
  status: string
  createdAt: Date
  readyForMerchantOnboarding  : boolean
  readyForCustomerOperations: boolean
  /**
   * Country-wide counts. Absent for a MARKET-scoped admin, who reads only its
   * country's identity and ACTIVE cities (Go ADR-0003 §18); every reader must
   * cope without it.
   */
  _count?: {
    cities:        number
    merchants:       number
    merchantTypes:   number
    documentTypes: number
  }
}

export interface CountryListResult {
  countries : CountrySummaryResult[]
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
}

export interface CreateCountryRequest {
  name : string
  code : string
  currency : string
  currencySymbol?: string
  phoneCode : string
  timezones : string[]
}


export interface CountryWithCities extends Country {
  cities: CountryCity[]
}

export interface CountryMerchantSnapshot {
  applications: {
    total:       number
    draft:       number
    submitted:   number
    underReview: number
    approved:    number
    rejected:    number
  }
  accounts: {
    total:     number
    active:    number
    suspended: number
    banned:    number
  }
  merchantTypes: Array<{
    name:  string
    count: number
  }>
}

//* Ranks active countries within scope by merchant applications submitted in
//* a given quarter — powers the /countries insights leaderboard. Always
//* returns every in-scope active country (ranked), so the frontend can
//* either slice to a top-5 or show all when there are fewer than 5.
export interface CountryOnboardingLeaderboardEntry {
  countryId: string
  name:      string
  slug:      string
  count:     number
}