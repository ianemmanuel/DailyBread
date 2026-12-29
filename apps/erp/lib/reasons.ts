import { AdminPermissions, type AdminPermissionKey } from "@repo/types/admin-app"

/** Who reads the reasons for admins' decisions: whoever writes them, and whoever
 *  gives one. The backend asks for one of the same. */
export const REASON_READERS: AdminPermissionKey[] = [
  AdminPermissions.SETTINGS_ACTION_REASONS_WRITE,
  AdminPermissions.MERCHANTS_MEALS_READ,
  AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW,
  AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_REVIEW,
  AdminPermissions.MERCHANTS_DOCUMENTS_REVIEW,
]

export const mayReadReasons = (permissions: readonly string[]) => REASON_READERS.some((p) => permissions.includes(p))
