import { Router } from "express"
import { AdminPermissions } from "@repo/types/enums"
import { requirePermission, requireAnyPermission } from "@/modules/admin/middleware"
import {
  handleListActionReasons,
  handleGetActionReason,
  handleCreateActionReason,
  handleUpdateActionReason,
} from "../../controllers/admin.actionReason.controller"

const actionReasonRouter: Router = Router()

// Reading reasons to populate a reject/needs-revision UI reuses the
// existing review permission — no new read permission, per approved decision.
// Outlet applications and documents have their own reviewers, who pick from the
// same library.
const READ  = requireAnyPermission([AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW, AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_REVIEW, AdminPermissions.MERCHANTS_DOCUMENTS_REVIEW])
const WRITE = requirePermission(AdminPermissions.SETTINGS_ACTION_REASONS_WRITE)

actionReasonRouter.get("/", READ, handleListActionReasons)
actionReasonRouter.post("/", WRITE, handleCreateActionReason)
actionReasonRouter.get("/:id", READ, handleGetActionReason)
actionReasonRouter.patch("/:id", WRITE, handleUpdateActionReason)

export default actionReasonRouter
