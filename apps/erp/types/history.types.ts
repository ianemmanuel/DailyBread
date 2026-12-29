import type { CatalogueMerchant, MenuCurrency } from "./catalogue.types"

export const HISTORY_KINDS = ["items", "offerings", "menus", "modifier-groups", "add-ons"] as const
export type HistoryKind = (typeof HISTORY_KINDS)[number]

export interface HistorySubject {
  id       : string
  name     : string
  /** Where, of an outlet offering. */
  outlet   : { id: string; name: string } | null
  status   : string
  /** Deleted, archived or retired; null while it is there. */
  removedAt: string | null
  merchant : CatalogueMerchant
  createdAt: string
  updatedAt: string
}

export interface HistorySubjects {
  subjects: HistorySubject[]; total: number; page: number; pageSize: number; totalPages: number
}

export interface HistoryEvent {
  id       : string
  /** The audit verb. */
  action   : string
  /** What the row is of: the subject, or something that is part of it. */
  about    : { type: string; id: string; name: string }
  outlet   : { id: string; name: string } | null
  /** A null name: nobody, or somebody no longer known. */
  actor    : { type: "ADMIN" | "MERCHANT" | "SYSTEM"; name: string | null }
  changes  : { before?: Record<string, unknown>; after?: Record<string, unknown> } | null
  reason   : {
    code: string | null; label: string | null; merchantMessage: string | null; isOther: boolean; internalNote: string | null; legacyText: string | null
  }
  /** Set when it was made at the time a scheduled change was set for. */
  scheduledChangeId: string | null
  createdAt: string
}

export interface History {
  subject : HistorySubject
  currency: MenuCurrency
  events  : HistoryEvent[]; total: number; page: number; pageSize: number; totalPages: number
}
