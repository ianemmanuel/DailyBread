import { z } from "zod"

/**
 * ROOT CAUSE OF THE PERSISTENT TYPE ERROR
 * ─────────────────────────────────────────
 * TanStack Form compares the schema's ~standard.types.input against the
 * form's inferred value type.
 *
 * z.array(...).default([])  →  input type: T[] | undefined   ← BREAKS
 * z.array(...)              →  input type: T[]               ← WORKS
 *
 * The form defaultValues already supply [] for every array field, so Zod's
 * .default([]) is redundant AND harmful — it makes the input type T[] | undefined
 * which is incompatible with the form's inferred T[].
 *
 * FIX: Remove .default([]) from all array fields. Use plain z.array(...).
 * The form supplies the default value via defaultValues; the schema only
 * validates shape.
 *
 * Same principle applies to scalar fields: z.string().default("") makes
 * input type string | undefined. Use plain z.string() instead.
 */

export const createAdminUserSchema = z.object({
  firstName      : z.string().min(2, "First name must be at least 2 characters"),
  middleName     : z.string(),
  lastName       : z.string().min(2, "Last name must be at least 2 characters"),
  email          : z.string().email("Please enter a valid work email address"),
  employeeId     : z.string(),
  roleId         : z.string().min(1, "Please select a role"),
  // No permissionKeys: creating an administrator grants nothing (the backend
  // refuses grants at provisioning — PERMISSIONS_NOT_GRANTABLE_AT_PROVISIONING).
  // Exactly one scope, always chosen: the backend refuses a missing one
  // (SCOPE_REQUIRED) rather than inheriting the creator's.
  scopes        : z.array(z.object({
    scopeType        : z.enum(["GLOBAL", "COUNTRY", "MARKET"]),
    countryId        : z.string().optional(),
    marketplaceAreaId: z.string().optional(),
  }))                                     // no .default() — form supplies []
    .length(1, "Choose the administrator's scope")
    .refine(([s]) => !s || s.scopeType === "GLOBAL" || (s.scopeType === "COUNTRY" ? !!s.countryId : !!s.marketplaceAreaId),
      "Pick the country or market for this scope"),
})

export type CreateAdminUserFormValues = z.output<typeof createAdminUserSchema>

export const suspendUserSchema = z.object({
  reason: z.string().min(5, "Please provide a reason of at least 5 characters"),
})

export const deactivateUserSchema = z.object({
  reason: z.string().min(5, "Please provide a reason of at least 5 characters"),
})