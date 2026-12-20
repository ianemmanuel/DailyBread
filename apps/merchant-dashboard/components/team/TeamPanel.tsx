"use client"

import * as React from "react"
import { toast } from "sonner"
import { Loader2, Mail, UserPlus, UserMinus, Pencil, LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { ClientApiError } from "@/lib/api/client"
import {
  useTeam, useInviteMember, useChangeMember, useRemoveMember, useResendInvitation, useRevokeInvitation, useLeaveTeam,
  type TeamMember, type MerchantRole, type MemberAccessInput,
} from "@/lib/queries/team"

/*
 * /settings/team body (merchant PLAN 1.5). Lists the team, invites by email, and
 * changes role / outlet scope. MERCHANT_ADMIN only: the Go backend refuses
 * anyone else, and refuses removing, demoting or leaving as the last
 * MERCHANT_ADMIN (409 LAST_MERCHANT_ADMIN), whatever this page offers.
 */

export interface TeamOutlet { id: string; name: string }

export const ROLE_LABEL: Record<MerchantRole, string> = {
  MERCHANT_ADMIN: "Merchant admin",
  OUTLET_MANAGER: "Outlet manager",
  STAFF         : "Staff",
}

export const ROLE_HELP: Record<MerchantRole, string> = {
  MERCHANT_ADMIN: "Runs the whole business: team, menu, locations, payouts and documents.",
  OUTLET_MANAGER: "Orders, opening hours and availability for the locations they are given.",
  STAFF         : "Orders only, for the locations they are given.",
}

const ROLES: MerchantRole[] = ["MERCHANT_ADMIN", "OUTLET_MANAGER", "STAFF"]

function errorText(err: unknown, fallback: string): string {
  if (err instanceof ClientApiError) {
    const detail = err.errors?.map((e) => e.message).join(" · ")
    return detail ? `${err.message} ${detail}` : err.message
  }
  return fallback
}

function describeScope(m: Pick<TeamMember, "role" | "outletScope" | "outletIds">, outlets: TeamOutlet[]): string {
  if (m.role === "MERCHANT_ADMIN" || m.outletScope === "ALL") return "All locations"
  const names = m.outletIds.map((id) => outlets.find((o) => o.id === id)?.name ?? "A location")
  return names.length ? names.join(", ") : "No locations"
}

/** Role plus (for a non-admin) the locations covered: the one form invite and edit share. */
function AccessFields({
  value, onChange, outlets,
}: { value: MemberAccessInput; onChange: (v: MemberAccessInput) => void; outlets: TeamOutlet[] }) {
  const admin = value.role === "MERCHANT_ADMIN"
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="team-role">Role</Label>
        <Select
          value={value.role}
          onValueChange={(role) => onChange({
            ...value, role: role as MerchantRole,
            // An admin always covers every location.
            outletScope: role === "MERCHANT_ADMIN" ? "ALL" : value.outletScope,
            outletIds  : role === "MERCHANT_ADMIN" ? [] : value.outletIds,
          })}
        >
          <SelectTrigger id="team-role"><SelectValue /></SelectTrigger>
          <SelectContent>
            {ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">{ROLE_HELP[value.role]}</p>
      </div>

      {!admin && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-foreground">Locations</legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio" name="scope" checked={value.outletScope === "ALL"}
              onChange={() => onChange({ ...value, outletScope: "ALL", outletIds: [] })}
            />
            All locations
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio" name="scope" checked={value.outletScope === "RESTRICTED"}
              onChange={() => onChange({ ...value, outletScope: "RESTRICTED" })}
            />
            Only the locations I choose
          </label>
          {value.outletScope === "RESTRICTED" && (
            <ul className="ml-6 space-y-1.5">
              {outlets.length === 0 && <li className="text-xs text-muted-foreground">You have no locations yet.</li>}
              {outlets.map((o) => (
                <li key={o.id}>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox" checked={value.outletIds.includes(o.id)}
                      onChange={(e) => onChange({
                        ...value,
                        outletIds: e.target.checked ? [...value.outletIds, o.id] : value.outletIds.filter((x) => x !== o.id),
                      })}
                    />
                    {o.name}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
      )}
    </div>
  )
}

const BLANK: MemberAccessInput = { role: "STAFF", outletScope: "ALL", outletIds: [] }
const needsLocations = (v: MemberAccessInput) => v.role !== "MERCHANT_ADMIN" && v.outletScope === "RESTRICTED" && v.outletIds.length === 0

function InviteDialog({ open, onOpenChange, outlets }: { open: boolean; onOpenChange: (o: boolean) => void; outlets: TeamOutlet[] }) {
  const invite = useInviteMember()
  const [email, setEmail] = React.useState("")
  const [access, setAccess] = React.useState<MemberAccessInput>(BLANK)
  const [link, setLink] = React.useState<string | null>(null)

  React.useEffect(() => { if (open) { setEmail(""); setAccess(BLANK); setLink(null) } }, [open])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    try {
      const res = await invite.mutateAsync({ email: email.trim(), ...access })
      toast.success("Invitation sent")
      if (res?.inviteUrl) setLink(res.inviteUrl)
      else onOpenChange(false)
    } catch (err) {
      toast.error(errorText(err, "Couldn't send the invitation"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a team member</DialogTitle>
          <DialogDescription>They get an email with a link that is valid for 7 days. They must sign in with this email address to accept.</DialogDescription>
        </DialogHeader>
        {link ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">The invitation was created. Share this link if the email doesn&apos;t arrive:</p>
            <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
            <DialogFooter><Button onClick={() => onOpenChange(false)}>Done</Button></DialogFooter>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="team-email">Email</Label>
              <Input id="team-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
            </div>
            <AccessFields value={access} onChange={setAccess} outlets={outlets} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={invite.isPending || !email.trim() || needsLocations(access)}>
                {invite.isPending && <Loader2 className="size-3.5 animate-spin" />} Send invitation
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function EditDialog({ member, onClose, outlets }: { member: TeamMember | null; onClose: () => void; outlets: TeamOutlet[] }) {
  const change = useChangeMember()
  const [access, setAccess] = React.useState<MemberAccessInput>(BLANK)
  React.useEffect(() => {
    if (member) setAccess({ role: member.role, outletScope: member.outletScope, outletIds: member.outletIds })
  }, [member])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!member) return
    try {
      await change.mutateAsync({ id: member.id, ...access })
      toast.success("Access updated")
      onClose()
    } catch (err) {
      toast.error(errorText(err, "Couldn't update access"))
    }
  }

  return (
    <Dialog open={!!member} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change access</DialogTitle>
          <DialogDescription>{member?.email}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <AccessFields value={access} onChange={setAccess} outlets={outlets} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={change.isPending || needsLocations(access)}>
              {change.isPending && <Loader2 className="size-3.5 animate-spin" />} Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function TeamPanel({ outlets }: { outlets: TeamOutlet[] }) {
  const { data: members, isLoading, error } = useTeam()
  const remove = useRemoveMember()
  const resend = useResendInvitation()
  const revoke = useRevokeInvitation()
  const leave = useLeaveTeam()
  const [inviting, setInviting] = React.useState(false)
  const [editing, setEditing] = React.useState<TeamMember | null>(null)

  async function run(fn: () => Promise<unknown>, ok: string, fail: string) {
    try { await fn(); toast.success(ok) } catch (err) { toast.error(errorText(err, fail)) }
  }

  if (isLoading) {
    return <div className="space-y-3"><Skeleton className="h-16 w-full rounded-xl" /><Skeleton className="h-16 w-full rounded-xl" /></div>
  }
  if (error) return <p className="text-sm text-destructive">{errorText(error, "Couldn't load your team.")}</p>

  const visible = (members ?? []).filter((m) => m.status !== "REMOVED")

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Your team</h2>
        <Button size="sm" onClick={() => setInviting(true)}><UserPlus className="size-3.5" /> Invite</Button>
      </div>

      <ul className="space-y-3">
        {visible.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-medium text-foreground">{m.email}</p>
                {m.isYou && <Badge variant="outline" className="text-[10px]">You</Badge>}
                <Badge variant="outline" className="text-[10px]">{ROLE_LABEL[m.role]}</Badge>
                {m.status === "INVITED" && (
                  <span className="rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-medium text-warning">
                    {m.invitation?.expired ? "Invitation expired" : "Invited"}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{describeScope(m, outlets)}</p>
            </div>

            <div className="flex items-center gap-2">
              {m.status === "INVITED" ? (
                <>
                  <Button size="sm" variant="outline" disabled={resend.isPending}
                    onClick={() => run(() => resend.mutateAsync(m.id), "Invitation resent", "Couldn't resend")}>
                    <Mail className="size-3.5" /> Resend
                  </Button>
                  <Button size="sm" variant="outline" disabled={revoke.isPending}
                    onClick={() => run(() => revoke.mutateAsync(m.id), "Invitation revoked", "Couldn't revoke")}>
                    Revoke
                  </Button>
                </>
              ) : m.isYou ? (
                <Button size="sm" variant="outline" disabled={leave.isPending}
                  onClick={() => { if (window.confirm("Leave this merchant? You will lose access to it.")) void run(async () => { await leave.mutateAsync(); window.location.assign("/") }, "You left the team", "Couldn't leave") }}>
                  <LogOut className="size-3.5" /> Leave
                </Button>
              ) : (
                <>
                  <Button size="sm" variant="outline" onClick={() => setEditing(m)}><Pencil className="size-3.5" /> Edit</Button>
                  <Button size="sm" variant="outline" disabled={remove.isPending}
                    onClick={() => { if (window.confirm(`Remove ${m.email} from the team?`)) void run(() => remove.mutateAsync(m.id), "Member removed", "Couldn't remove") }}>
                    <UserMinus className="size-3.5" /> Remove
                  </Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>

      <InviteDialog open={inviting} onOpenChange={setInviting} outlets={outlets} />
      <EditDialog member={editing} onClose={() => setEditing(null)} outlets={outlets} />
    </div>
  )
}
