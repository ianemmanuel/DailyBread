import { Router } from "express"
import { requirePermission } from "@/modules/admin/middleware"
import { AdminPermissions } from "@repo/types/enums"
import { handleListZones, handleCreateZone } from "../../controllers/admin.zone.controller"
import {
    handleGetMarketSignalSummary,
    handleListMarketSignals,
    handleRecordMarketSignal,
} from "../../controllers/admin.marketSignal.controller"

/*
 * What is left under /cities is the legacy zone and market-signal surface
 * (Y14-Y18), which geography slice 12 deletes. City itself (Y1-Y9: read,
 * create, update, activate, deactivate, boundary, snapshot) is Go's since
 * slice 11: /api/admin/v1/geography/cities. The gateway sends only these
 * paths here.
 */
const cityRouter: Router = Router()

const ZONES_READ  = requirePermission(AdminPermissions.SETTINGS_ZONES_READ)
const ZONES_WRITE = requirePermission(AdminPermissions.SETTINGS_ZONES_WRITE)

// Operational zones — gated on settings:zones:* (city-scoped-friendly),
// not settings:geography:* (see admin.zone.service.ts / the review doc).
cityRouter.get("/:cityRef/zones", ZONES_READ, handleListZones)
cityRouter.post("/:cityRef/zones", ZONES_WRITE, handleCreateZone)

// Market signals (supply/demand ahead of operating) — same gating as zones.
cityRouter.get("/:cityRef/market-signals/summary", ZONES_READ, handleGetMarketSignalSummary)
cityRouter.get("/:cityRef/market-signals", ZONES_READ, handleListMarketSignals)
cityRouter.post("/:cityRef/market-signals", ZONES_WRITE, handleRecordMarketSignal)

export default cityRouter
