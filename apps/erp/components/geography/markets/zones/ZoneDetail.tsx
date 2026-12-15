"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import type {
  MarketplaceAreaBoundary, OperationalZone, OperationalZoneCapabilities, OperationalZoneRevision,
} from "@repo/types/admin-app"
import { DynamicAreaMap } from "../DynamicAreaMap"
import type { ContextArea } from "../AreaMap"
import { AreaApiError, zoneRequest } from "../api"
import { ZoneStateBadge } from "./ZoneStateBadge"
import { CAPABILITY_HELP, CAPABILITY_LABELS, NOT_ACTIVE_WARNING } from "./capabilities"

interface Props {
  zone   : OperationalZone
  /** The area and the sibling zones, drawn for context. */
  context: ContextArea[]
  history: OperationalZoneRevision[] | null
}

type Transition = "activate" | "deactivate" | "retire" | "delete"

const ACTION_LABEL: Record<string, string> = {
  created: "Created", updated: "Details changed", boundary_changed: "Boundary changed",
  capabilities_changed: "Capabilities changed", activated: "Activated", deactivated: "Deactivated",
  retired: "Retired", deleted: "Deleted",
}

const REASON_REQUIRED: Record<Transition, boolean> = { activate: false, deactivate: true, retire: true, delete: false }

// Fixed locale so server and client render the same text.
const fmt = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }) + " UTC"

function refusal(e: unknown) {
  if (e instanceof AreaApiError && e.code === "CONCURRENT_MODIFICATION") return "Someone changed this zone just now. The page has been reloaded"
  return e instanceof Error ? e.message : undefined
}

export function ZoneDetail({ zone, context, history }: Props) {
  const router = useRouter()
  const acts = zone.actions ?? {
    edit: false, editBoundary: false, editCapabilities: false, activate: false, deactivate: false, retire: false, delete: false,
  }
  const version = zone.updatedAt
  const active = zone.state === "ACTIVE"

  const [name, setName] = useState(zone.name)
  const [publicName, setPublicName] = useState(zone.publicName)
  const dirty = name !== zone.name || publicName !== zone.publicName

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<MarketplaceAreaBoundary | null>(null)
  const [pushV, setPushV] = useState(0)
  const [boundaryReason, setBoundaryReason] = useState("")

  const [busy, setBusy] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Transition | null>(null)
  const [reason, setReason] = useState("")
  // A flag change on an active zone waits for its reason.
  const [pending, setPending] = useState<{ field: keyof OperationalZoneCapabilities; value: boolean } | null>(null)

  async function run(key: string, fn: () => Promise<unknown>, ok: string, title: string) {
    setBusy(key)
    try {
      await fn()
      toast.success(ok)
      return true
    } catch (e) {
      toast.error(e instanceof AreaApiError && e.code === "ZONE_OUTSIDE_AREA" ? "Outside the marketplace area" : e instanceof AreaApiError && e.code === "ZONE_OVERLAP" ? "Overlaps another zone" : title,
        { description: refusal(e) })
      if (e instanceof AreaApiError && (e.status === 409 || e.status === 404)) router.refresh()
      return false
    } finally {
      setBusy(null)
    }
  }

  async function saveDetails() {
    if (await run("details", () => zoneRequest(`/${zone.id}`, { method: "PATCH",
      body: { expectedUpdatedAt: version, name, publicName } }), "Details saved", "Couldn't save the details")) router.refresh()
  }

  function startEditing() {
    setEditing(true)
    setBoundaryReason("")
    setPushV((v) => v + 1)
  }

  async function saveBoundary() {
    if (!draft) { toast.error("Draw the boundary first"); return }
    if (await run("boundary", () => zoneRequest(`/${zone.id}/boundary`, { method: "PUT",
      body: { expectedUpdatedAt: version, boundaries: draft, ...(boundaryReason.trim() ? { reason: boundaryReason.trim() } : {}) } }),
      "Boundary saved", "Couldn't save the boundary")) {
      setEditing(false)
      router.refresh()
    }
  }

  async function saveCapability(field: keyof OperationalZoneCapabilities, value: boolean, why: string) {
    if (await run(field, () => zoneRequest(`/${zone.id}/capabilities`, { method: "PATCH",
      body: { expectedUpdatedAt: version, [field]: value, ...(why ? { reason: why } : {}) } }), "Capabilities saved", "Couldn't save the capabilities")) {
      setPending(null)
      setReason("")
      router.refresh()
    }
  }

  function toggle(field: keyof OperationalZoneCapabilities, value: boolean) {
    if (active) { setPending({ field, value }); setReason(""); return }
    void saveCapability(field, value, "")
  }

  async function confirmTransition() {
    const t = dialog
    if (!t) return
    const ok = await run(t, () => t === "delete"
      ? zoneRequest(`/${zone.id}?${new URLSearchParams({ expectedUpdatedAt: version, ...(reason ? { reason } : {}) })}`, { method: "DELETE" })
      : zoneRequest(`/${zone.id}/${t}`, { method: "POST", body: { expectedUpdatedAt: version, reason } }),
      { activate: "Zone activated", deactivate: "Zone deactivated", retire: "Zone retired", delete: "Draft deleted" }[t],
      { activate: "Couldn't activate", deactivate: "Couldn't deactivate", retire: "Couldn't retire", delete: "Couldn't delete" }[t])
    if (!ok) return
    setDialog(null)
    setReason("")
    if (t === "delete") router.push(`/geography/markets/${zone.marketplaceAreaId}`)
    router.refresh()
  }

  const needsReason = dialog !== null && REASON_REQUIRED[dialog]

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold">{zone.name}</h1>
            <ZoneStateBadge state={zone.state} />
          </div>
          <p className="text-sm text-muted-foreground">
            {zone.area.name} · {zone.country.name} · public name “{zone.publicName}”
          </p>
        </div>
        <div className="flex gap-2">
          {acts.activate && <Button variant="success" onClick={() => setDialog("activate")}>Activate</Button>}
          {acts.deactivate && <Button variant="warning" onClick={() => setDialog("deactivate")}>Deactivate</Button>}
          {acts.retire && <Button variant="warning" onClick={() => setDialog("retire")}>Retire</Button>}
          {acts.delete && <Button variant="destructive" onClick={() => setDialog("delete")}>Delete draft</Button>}
        </div>
      </div>

      {zone.state === "DRAFT" && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {zone.boundaries ? NOT_ACTIVE_WARNING : "This draft has no boundary. Draw one before it can be activated."}
          {zone.area.state !== "AUTHORIZED" && zone.area.state !== "RETIRED" && " Its marketplace area must be authorized before the zone can be activated."}
        </p>
      )}
      {zone.area.state === "RETIRED" && zone.state !== "RETIRED" && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          The marketplace area of this zone is retired, so the zone can no longer be changed or activated.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3 rounded-lg border p-4">
            <h2 className="text-sm font-semibold">Details</h2>
            <div className="grid gap-1.5"><Label htmlFor="z-name">Operations name</Label>
              <Input id="z-name" value={name} disabled={!acts.edit} maxLength={120} onChange={(e) => setName(e.target.value)} /></div>
            <div className="grid gap-1.5"><Label htmlFor="z-public">Public name</Label>
              <Input id="z-public" value={publicName} disabled={!acts.edit} maxLength={120} onChange={(e) => setPublicName(e.target.value)} /></div>
            {acts.edit && (
              <Button onClick={saveDetails} disabled={!dirty || busy !== null}>
                {busy === "details" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save details
              </Button>
            )}
          </section>

          <section className="flex flex-col gap-3 rounded-lg border p-4">
            <h2 className="text-sm font-semibold">Capabilities</h2>
            <p className="text-xs text-muted-foreground">
              Independent switches, not a ladder. They take effect only while the zone is active and its area is authorized;
              outlet registration is set on the marketplace area.
            </p>
            {(Object.keys(CAPABILITY_LABELS) as (keyof OperationalZoneCapabilities)[]).map((field) => (
              <div key={field} className="flex items-start justify-between gap-3">
                <div><p className="text-sm font-medium">{CAPABILITY_LABELS[field]}</p>
                  <p className="text-xs text-muted-foreground">{CAPABILITY_HELP[field]}</p></div>
                <Switch aria-label={CAPABILITY_LABELS[field]} checked={zone.capabilities[field]}
                  disabled={!acts.editCapabilities || busy !== null} onCheckedChange={(v) => toggle(field, v)} />
              </div>
            ))}
          </section>
        </div>

        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Boundary</h2>
            {acts.editBoundary && !editing && (
              <Button variant="outline" size="sm" onClick={startEditing}><Pencil className="mr-2 h-3.5 w-3.5" />
                {zone.boundaries ? "Edit boundary" : "Draw boundary"}</Button>
            )}
            {editing && (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(false)} disabled={busy !== null}>Cancel</Button>
                <Button size="sm" onClick={saveBoundary} disabled={busy !== null || !draft || (active && !boundaryReason.trim())}>
                  {busy === "boundary" && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}Save boundary</Button>
              </div>
            )}
          </div>
          {editing && (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-muted-foreground">
                The zone must stay inside its marketplace area and may touch, but never overlap, another zone. It is refused, never clipped.
              </p>
              {active && (
                <div className="grid gap-1.5"><Label htmlFor="b-reason">Reason</Label>
                  <Input id="b-reason" value={boundaryReason} maxLength={500} onChange={(e) => setBoundaryReason(e.target.value)} /></div>
              )}
            </div>
          )}
          <DynamicAreaMap context={context} current={zone.boundaries} editing={editing} draft={zone.boundaries}
            draftVersion={pushV} onDraftChange={setDraft}
            onSelectArea={(id) => { if (id !== zone.marketplaceAreaId) router.push(`/geography/markets/${zone.marketplaceAreaId}/zones/${id}`) }}
            className="h-[520px]" />
        </section>
      </div>

      <section className="flex flex-col gap-2 rounded-lg border p-4">
        <h2 className="text-sm font-semibold">History</h2>
        {history === null ? (
          <p className="text-sm text-muted-foreground">History is unavailable right now.</p>
        ) : (
          <ol className="flex flex-col divide-y">
            {history.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                <span><span className="font-medium">{ACTION_LABEL[r.action] ?? r.action}</span>
                  {r.reason && <span className="text-muted-foreground"> · “{r.reason}”</span>}</span>
                <span className="text-xs text-muted-foreground">{r.actor.name || r.actor.email} · {fmt(r.createdAt)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <AlertDialog open={dialog !== null} onOpenChange={(o) => { if (!o && busy === null) { setDialog(null); setReason("") } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dialog === "activate" ? `Activate ${zone.name}?` : dialog === "deactivate" ? `Deactivate ${zone.name}?`
                : dialog === "retire" ? `Retire ${zone.name}?` : `Delete the draft ${zone.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dialog === "activate" && "The zone launches with the capabilities switched on. It can be deactivated later."}
              {dialog === "deactivate" && `The zone goes back to a draft. ${NOT_ACTIVE_WARNING}`}
              {dialog === "retire" && `Retiring is final. The zone stays in the history, no longer counts for overlap, and its ground can be used by a new zone. ${NOT_ACTIVE_WARNING}`}
              {dialog === "delete" && "The draft is removed. Its history is kept. A zone that has ever been active cannot be deleted; retire it instead."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="t-reason">Reason{needsReason ? "" : " (optional)"}</Label>
            <Textarea id="t-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </div>
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => { setDialog(null); setReason("") }} disabled={busy !== null}>Cancel</Button>
            <Button variant={dialog === "activate" ? "success" : dialog === "delete" ? "destructive" : "warning"}
              onClick={confirmTransition} disabled={busy !== null || (needsReason && !reason.trim())}>
              {busy !== null && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {dialog === "activate" ? "Activate" : dialog === "deactivate" ? "Deactivate" : dialog === "retire" ? "Retire" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={pending !== null} onOpenChange={(o) => { if (!o && busy === null) { setPending(null); setReason("") } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending ? `Switch ${CAPABILITY_LABELS[pending.field].toLowerCase()} ${pending.value ? "on" : "off"}?` : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>This zone is active, so the change takes effect at once. A reason is required.</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="c-reason">Reason</Label>
            <Textarea id="c-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </div>
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => { setPending(null); setReason("") }} disabled={busy !== null}>Cancel</Button>
            <Button onClick={() => pending && saveCapability(pending.field, pending.value, reason.trim())}
              disabled={busy !== null || !reason.trim()}>
              {busy !== null && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
