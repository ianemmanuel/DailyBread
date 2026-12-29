"use client"

import type { Acknowledged, ItemStatus, MenuItem, MenuItemImage, MenuOutletOption, PendingChange, PriceRule, Ref, Review, Serving, Versioned } from "./menu"
import { send, useMenuWrite } from "./menu"

/*
 * MENUS, SCHEDULED CHANGES and what ONE OUTLET does its own way, as the Go
 * backend serves them (backend/docs/catalogue.md).
 *
 * A menu is the merchant's: a named set of items, the outlets that serve it and
 * when. It holds no price and no availability: those are the outlet's. From the
 * first menu published at an outlet, its published menus say what it sells.
 */

export type MenuStatus = "DRAFT" | "PUBLISHED" | "RETIRED"

/** "HH:mm" on the outlet's clock. An end at or before the start is the next day; 00:00 to 00:00 is all day. */
export interface MenuHours { openTime: string; closeTime: string }

export interface MenuSchedule {
  alwaysOn: boolean
  windows : (MenuHours & { dayOfWeek: string })[]
  /** Dates that differ from the week: other hours, or none. */
  dates   : { date: string; hours: MenuHours[] }[]
}

export interface MenuOutlet extends MenuOutletOption {
  /** Its own schedule; null = the menu's. */
  schedule: MenuSchedule | null
  /** What the schedule says there now; null unless the menu is published. */
  serving : Serving | null
}

export interface MerchantMenu extends Ref, Review {
  /** What customers read: its name, or a neutral one while its words are held. */
  heading      : string
  description  : string | null
  status       : MenuStatus
  image        : MenuItemImage | null
  schedule     : MenuSchedule
  items        : (Ref & { status: ItemStatus; isCombo: boolean })[]
  outlets      : MenuOutlet[]
  pendingChange: PendingChange | null
  createdAt    : string
  updatedAt    : string
}

export interface MenuPayload {
  name       : string
  description: string | null
  image      : null | { keep: true } | { uploadId: string }
  schedule   : MenuSchedule
  itemIds    : string[]
  outlets    : { outletId: string; schedule: MenuSchedule | null }[]
}

export const useCreateMenu = () => useMenuWrite((body: MenuPayload) => send<MerchantMenu>("POST", "/menus", body))

export const useUpdateMenu = (menuId: string) =>
  useMenuWrite((body: MenuPayload & Versioned) => send<MerchantMenu>("PUT", `/menus/${menuId}`, body))

export const useSetMenuStatus = (menuId: string) =>
  useMenuWrite((body: { status: "PUBLISHED" | "RETIRED" } & Versioned & Acknowledged) =>
    send<MerchantMenu>("POST", `/menus/${menuId}/status`, body))

/** What publishing or retiring a menu does at one outlet. */
export interface MenuStatusImpact extends Ref {
  /** Its first published menu: from then on it sells only what is on one. */
  adoptsMenus: boolean
  hides      : Ref[]
  shows      : Ref[]
  /** How many items it still sells; none takes it off the marketplace. */
  left       : number
}

/** Asked, never saved: the backend makes the change and undoes it. */
export const menuStatusImpact = async (menuId: string, status: "PUBLISHED" | "RETIRED") =>
  (await send<{ outlets: MenuStatusImpact[] }>("POST", `/menus/${menuId}/status/impact`, { status })).outlets

// ─── Scheduled changes ───────────────────────────────────────────────────────

/** NO_EFFECT: when its time came, what it was to set was already so. */
export type ScheduledStatus = "PENDING" | "APPLIED" | "NO_EFFECT" | "CANCELLED" | "FAILED"

export interface ScheduledChange extends PendingChange {
  status   : ScheduledStatus
  menu     : Ref | null
  item     : Ref | null
  outlet   : Ref | null
  endedAt  : string | null
  /** Why it did not happen. Nothing was changed. */
  failure  : { code: string; message: string } | null
  createdAt: string
}

export interface ScheduledChangeList { scheduledChanges: ScheduledChange[]; total: number; page: number; pageSize: number; totalPages: number }

/** `at` is on the outlet's clock for a change at one outlet, else on `timezone`,
 *  which is only needed when the merchant's outlets keep different clocks. */
export interface NewScheduledChange {
  kind     : PendingChange["kind"]
  menuId  ?: string
  itemId  ?: string
  outletId?: string
  price   ?: PriceRule
  at       : string
  timezone?: string
}

export const useScheduleChange = () =>
  useMenuWrite((body: NewScheduledChange) => send<ScheduledChange>("POST", "/scheduled-changes", body))

export const useCancelScheduled = () =>
  useMenuWrite((changeId: string) => send<ScheduledChange>("DELETE", `/scheduled-changes/${changeId}`))

// ─── One outlet's own catalogue ──────────────────────────────────────────────

/** A choice or an add-on at the outlet. */
export interface OutletChoice extends Ref {
  groupName        ?: string
  isAvailable       : boolean
  soldOutUntil      : string | null
  /** Switched off for every outlet, which no outlet can undo. */
  soldOutEverywhere : boolean
}

/** `order` is null while the outlet follows the merchant's own. */
export interface SectionArrangement { order: string[] | null; hidden: string[] }

export interface OutletMenu {
  outlet     : MenuOutletOption
  /** It has published a menu, so it sells only what is on its published menus. */
  governedByMenus: boolean
  /** Its published menus, and when it serves each. */
  menus      : (Ref & { heading: string; serving: Serving | null })[]
  /** Customers are offered this outlet at all, and may order from it now. */
  isTrading  : boolean
  isOpenNow  : boolean
  /** In this outlet's order. `heading` is what customers read. */
  sections   : (Ref & { hidden: boolean; heading: string })[]
  arrangement: SectionArrangement
  /** Each with only this outlet's offering. */
  items      : MenuItem[]
  choices    : OutletChoice[]
  addOns     : OutletChoice[]
}

export const useArrangeSections = (outletId: string) =>
  useMenuWrite((body: SectionArrangement & { expected: SectionArrangement }) => send("PUT", `/outlets/${outletId}/sections`, body))

export const useMoveOffering = (outletId: string) =>
  useMenuWrite(({ offeringId, ...body }: { offeringId: string; sectionId: string | null; expected: string | null }) =>
    send("PUT", `/outlets/${outletId}/offerings/${offeringId}/section`, body))
