import type { ReasonAction } from "@repo/types/enums"

/* The action-reason library, as the Go backend returns it (its docs/reasons.md). */

export interface ReasonRow {
  id           : string
  /** SYSTEM identifier — generated from the first name, never edited. */
  code         : string
  label        : string
  merchantMessage: string | null
  isActive     : boolean
  /** The actions that take their reason from the library, which this one justifies. */
  appliesTo    : ReasonAction[]
  /** Actions it was also written for that take free text today; kept on save. */
  otherUses    : string[]
  countryId    : string | null
  countryName  : string | null
  /** A country version: the platform reason it replaces in its country. */
  replacesPlatformId: string | null
  /** A platform reason: the countries that replaced it with their own version. */
  countryVersions   : { id: string; countryName: string }[]
  canManage           : boolean
  canAddCountryVersion: boolean
  createdAt : string
  /** The version an edit is made on. */
  updatedAt : string
}

export interface ReasonLibrary {
  reasons         : ReasonRow[]
  total           : number
  page            : number
  pageSize        : number
  totalPages      : number
  canCreateGlobal : boolean
  /** Set for a COUNTRY admin who may add their own country's reasons and
   *  country versions of platform reasons. */
  canCreateCountry: { id: string; name: string } | null
  /** The actions this admin may write reasons for (server-computed from
   *  their effective permissions); the form offers exactly these. */
  authorableActions: ReasonAction[]
}

export interface ReasonDetail extends ReasonRow {
  /** For a country version: the platform reason it replaces. */
  platform : { id: string; label: string; merchantMessage: string | null } | null
  canCreateCountry: { id: string; name: string } | null
  authorableActions: ReasonAction[]
}
