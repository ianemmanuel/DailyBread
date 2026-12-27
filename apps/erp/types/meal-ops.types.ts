import type { MealReasonAction } from "@repo/types/enums"

/* The action-reason library, as the Express backend returns it. */

export interface MealReasonLibraryRow {
  id           : string
  /** SYSTEM identifier — generated from the first name, never edited. */
  code         : string
  label        : string
  merchantMessage: string | null
  isActive     : boolean
  /** Only the meal actions this reason justifies. */
  appliesTo    : MealReasonAction[]
  /** Non-meal actions the same reason also serves (kept on save). */
  otherUses    : string[]
  countryId    : string | null
  countryName  : string | null
  /** A country version: the platform reason it replaces in its country. */
  replacesPlatformId: string | null
  /** A platform reason: the countries that replaced it with their own version. */
  countryVersions   : { id: string; countryName: string }[]
  canManage           : boolean
  canAddCountryVersion: boolean
}

export interface MealReasonLibrary {
  reasons         : MealReasonLibraryRow[]
  total           : number
  page            : number
  pageSize        : number
  totalPages      : number
  canCreateGlobal : boolean
  /** Set for a COUNTRY admin who may add their own country's reasons and
   *  country versions of platform reasons. */
  canCreateCountry: { id: string; name: string } | null
  /** The meal actions this admin may write reasons for (server-computed from
   *  their effective permissions); the form offers exactly these. */
  authorableActions: MealReasonAction[]
}

export interface MealReasonDetail extends MealReasonLibraryRow {
  createdAt: string
  /** For a country version: the platform reason it replaces. */
  platform : { id: string; label: string; merchantMessage: string | null } | null
  canCreateCountry: { id: string; name: string } | null
  authorableActions: MealReasonAction[]
}
