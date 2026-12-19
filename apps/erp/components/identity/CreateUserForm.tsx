"use client"

import { useRouter } from "next/navigation"
import { useForm } from "@tanstack/react-form"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RoleCombobox } from "@/components/identity/RoleCombobox"
import { ScopeSelector } from "@/components/identity/ScopeSelector"
import {
  createAdminUserSchema,
  type CreateAdminUserFormValues,
} from "@/lib/zod/identity"
import { getFieldError } from "@/lib/forms/form-helpers"
import type { AdminRole, AdminSessionData } from "@/types"

interface Props {
  roles  : AdminRole[]
  session: AdminSessionData
}

export function CreateUserForm({ roles: allRoles, session }: Props) {
  const router = useRouter()
  // Only roles the server says are assignable here (never super_admin).
  const roles = allRoles.filter((r) => r.assignable !== false)
  const tiersOf = (roleId: string) => roles.find((r) => r.id === roleId)?.allowedScopes ?? []
  const isGlobalActor  = session.scope.isGlobal
  const actorCountries = session.scope.countryIds

  /*
   * WHY NO GENERIC on useForm():
   * In TanStack Form v0.41+, useForm() does NOT accept a single type argument.
   * The signature requires ~12 internal generics. Passing <CreateAdminUserFormValues>
   * triggers "Expected 12 type arguments, but got 1".
   *
   * The correct approach: let TypeScript INFER the form type from defaultValues.
   * Cast defaultValues with `as CreateAdminUserFormValues` to assert the shape.
   * The schema validator then aligns because its output type matches defaultValues.
   *
   */
  const form = useForm({
    defaultValues: {
      firstName     : "",
      middleName    : "",
      lastName      : "",
      email         : "",
      employeeId    : "",
      roleId        : "",
      scopes        : [] as CreateAdminUserFormValues["scopes"],
    } as CreateAdminUserFormValues,
    validators: {
      onSubmit: createAdminUserSchema,
    },
    onSubmit: async ({ value }) => {
      const payload = {
        ...value,
        employeeId: value.employeeId.trim() || undefined,
        middleName: value.middleName.trim() || undefined,
        scopes    : value.scopes,
      }

      const res = await fetch("/api/identity/users", {
        method : "POST",
        headers: { "Content-Type": "application/json" },
        body   : JSON.stringify(payload),
      })

      if (res.ok) {
        const data = await res.json()
        toast.success("Admin user created", {
          description: `${value.firstName} ${value.lastName} has been added.`,
        })
        router.push(`/identity/${data.data?.id ?? ""}`)
      } else {
        const data = await res.json()
        form.setErrorMap({
          onSubmit: data.message ?? "Failed to create user. Please try again.",
        })
      }
    },
  })

  const submitError = form.state.errorMap.onSubmit

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); form.handleSubmit() }}
      className="space-y-6"
    >
      {submitError && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {getFieldError(submitError)}
        </div>
      )}

      {/* Personal details */}
      <div className="admin-card space-y-4">
        <h2 className="text-sm font-semibold text-foreground">Personal Details</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <form.Field name="firstName" validators={{ onBlur: createAdminUserSchema.shape.firstName }}>
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="firstName">First name *</Label>
                <Input id="firstName" placeholder="Jane"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur} />
                {field.state.meta.errors[0] && (
                  <p className="text-xs text-destructive">{getFieldError(field.state.meta.errors[0])}</p>
                )}
              </div>
            )}
          </form.Field>
          <form.Field name="middleName">
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="middleName">Middle name</Label>
                <Input id="middleName" placeholder="Optional"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)} />
              </div>
            )}
          </form.Field>
          <form.Field name="lastName" validators={{ onBlur: createAdminUserSchema.shape.lastName }}>
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="lastName">Last name *</Label>
                <Input id="lastName" placeholder="Doe"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur} />
                {field.state.meta.errors[0] && (
                  <p className="text-xs text-destructive">{getFieldError(field.state.meta.errors[0])}</p>
                )}
              </div>
            )}
          </form.Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <form.Field name="email" validators={{ onBlur: createAdminUserSchema.shape.email }}>
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="email">Work email *</Label>
                <Input id="email" type="email" placeholder="jane@dailybread.com"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur} />
                {field.state.meta.errors[0] && (
                  <p className="text-xs text-destructive">{getFieldError(field.state.meta.errors[0])}</p>
                )}
              </div>
            )}
          </form.Field>
          <form.Field name="employeeId">
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="employeeId">Employee ID <span className="text-muted-foreground">(optional)</span></Label>
                <Input id="employeeId" placeholder="EMP-0042"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)} />
              </div>
            )}
          </form.Field>
        </div>
      </div>

      {/* Role */}
      <div className="admin-card space-y-4">
        <h2 className="text-sm font-semibold text-foreground">Role</h2>
        <p className="text-xs text-muted-foreground">
          The role is the ceiling: which permissions this person may ever be given. A new administrator
          starts with none — they are assigned after creation, by a lead of their department or, for a
          department&apos;s first lead, through recovery.
        </p>
        <form.Field name="roleId" validators={{ onBlur: createAdminUserSchema.shape.roleId }}>
          {(field) => (
            <div className="space-y-1.5">
              <Label>Role *</Label>
              <RoleCombobox
                roles={roles}
                value={field.state.value}
                onChange={(v) => {
                  field.handleChange(v)
                  // A scope the new role cannot hold is dropped rather than kept as a silent mismatch.
                  const current = form.getFieldValue("scopes")[0]
                  if (current && !tiersOf(v).includes(current.scopeType)) form.setFieldValue("scopes", [])
                }}
              />
              {field.state.value && (
                <p className="text-xs text-muted-foreground">
                  {roles.find((r) => r.id === field.state.value)?.description}
                </p>
              )}
              {field.state.meta.errors[0] && (
                <p className="text-xs text-destructive">{getFieldError(field.state.meta.errors[0])}</p>
              )}
            </div>
          )}
        </form.Field>
      </div>

      {/* Scope */}
      <div className="admin-card space-y-4">
        <h2 className="text-sm font-semibold text-foreground">Geographic Scope</h2>
        <p className="text-xs text-muted-foreground">
          Required. One scope: global, one country, or one market — only those this role may hold
          {isGlobalActor ? "" : ", inside your own country"}. It is never filled in from yours.
        </p>
        <form.Subscribe selector={(s) => s.values.roleId}>
          {(roleId) => (
            <form.Field name="scopes">
              {(field) => (
                <div className="space-y-1.5">
                  <ScopeSelector
                    isGlobalActor={isGlobalActor}
                    actorCountries={actorCountries}
                    value={field.state.value}
                    onChange={(s) => field.handleChange(s)}
                    showHeader={false}
                    allowedTiers={roleId ? tiersOf(roleId) : undefined}
                  />
                  {field.state.meta.errors[0] && (
                    <p className="text-xs text-destructive">{getFieldError(field.state.meta.errors[0])}</p>
                  )}
                </div>
              )}
            </form.Field>
          )}
        </form.Subscribe>
      </div>

      {/* Submit */}
      <form.Subscribe selector={(s) => ({ isSubmitting: s.isSubmitting, canSubmit: s.canSubmit })}>
        {({ isSubmitting, canSubmit }) => (
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={isSubmitting || !canSubmit}>
              {isSubmitting ? "Creating…" : "Create User"}
            </Button>
            <Button type="button" variant="ghost" disabled={isSubmitting}
              onClick={() => router.push("/identity")}>
              Cancel
            </Button>
          </div>
        )}
      </form.Subscribe>
    </form>
  )
}