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
import type { MarketplaceArea, MarketplaceAreaBoundary, MarketplaceAreaRevision } from "@repo/types/admin-app"
import { DynamicAreaMap } from "./DynamicAreaMap"
import type { ContextArea } from "./AreaMap"
import { AreaStateBadge } from "./AreaStateBadge"
import { areaRequest, AreaApiError } from "./api"

interface Props {
  area     : MarketplaceArea
  context  : ContextArea[]
  history  : MarketplaceAreaRevision[] | null
}

type Transition = "authorize" | "retire" | "delete"

const ACTION_LABEL: Record<string, string> = {
  created: "Created", updated: "Details changed", boundary_changed: "Boundary changed", policy_changed: "Policy changed",
  authorized: "Authorized", retired: "Retired", deleted: "Deleted",
}

// Fixed locale so server and client render the same text.
const fmt = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }) + " UTC"

function refusal(e: unknown) {
  if (e instanceof AreaApiError && e.code === "CONCURRENT_MODIFICATION") return "Someone changed this area just now. The page has been reloaded"
  return e instanceof Error ? e.message : undefined
}

export function AreaDetail({ area, context, history }: Props) {
  const router = useRouter()
  const acts = area.actions ?? { edit: false, editBoundary: false, editPolicy: false, authorize: false, retire: false, delete: false }
  const version = area.updatedAt

  // details
  const [name, setName] = useState(area.name)
  const [publicName, setPublicName] = useState(area.publicName)
  const [slug, setSlug] = useState(area.slug)
  const [timezone, setTimezone] = useState(area.timezone)
  const dirty = name !== area.name || publicName !== area.publicName || slug !== area.slug || timezone !== area.timezone

  // boundary
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<MarketplaceAreaBoundary | null>(null)
  const [pushV, setPushV] = useState(0)

  const [busy, setBusy] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Transition | null>(null)
  const [reason, setReason] = useState("")

  async function run(key: string, fn: () => Promise<unknown>, ok: string, title: string) {
    setBusy(key)
    try {
      await fn()
      toast.success(ok)
      return true
    } catch (e) {
      const t = e instanceof AreaApiError && e.code === "AREA_OVERLAP" ? "Overlaps another area" : title
      toast.error(t, { description: refusal(e) })
      if (e instanceof AreaApiError && (e.status === 409 || e.status === 404)) router.refresh()
      return false
    } finally {
      setBusy(null)
    }
  }

  async function saveDetails() {
    if (await run("details", () => areaRequest(`/${area.id}`, { method: "PATCH",
      body: { expectedUpdatedAt: version, name, publicName, slug, timezone } }), "Details saved", "Couldn't save the details")) router.refresh()
  }

  function startEditing() {
    setEditing(true)
    setPushV((v) => v + 1) // load the saved shape into the editor
  }

  async function saveBoundary() {
    if (!draft) { toast.error("Draw the boundary first"); return }
    if (await run("boundary", () => areaRequest(`/${area.id}/boundary`, { method: "PUT",
      body: { expectedUpdatedAt: version, boundaries: draft } }), "Boundary saved", "Couldn't save the boundary")) {
      setEditing(false)
      router.refresh()
    }
  }

  async function setPolicy(field: "outletRegistrationEnabled" | "externalPlatformDeliveryEnabled" | "externalMerchantDeliveryEnabled", value: boolean) {
    if (await run(field, () => areaRequest(`/${area.id}/policy`, { method: "PATCH",
      body: { expectedUpdatedAt: version, [field]: value } }), "Policy saved", "Couldn't save the policy")) router.refresh()
  }

  async function confirmTransition() {
    const t = dialog
    if (!t) return
    const ok = await run(t, () => t === "delete"
      ? areaRequest(`/${area.id}?${new URLSearchParams({ expectedUpdatedAt: version, ...(reason ? { reason } : {}) })}`, { method: "DELETE" })
      : areaRequest(`/${area.id}/${t}`, { method: "POST", body: { expectedUpdatedAt: version, reason } }),
      { authorize: "Area authorized", retire: "Area retired", delete: "Draft deleted" }[t],
      { authorize: "Couldn't authorize", retire: "Couldn't retire", delete: "Couldn't delete" }[t])
    if (!ok) return
    setDialog(null)
    setReason("")
    if (t === "delete") router.push("/geography/markets")
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold">{area.name}</h1>
            <AreaStateBadge state={area.state} />
          </div>
          <p className="text-sm text-muted-foreground">
            {area.country.name} · public name “{area.publicName}” · /city/{area.slug} · {area.timezone}
          </p>
        </div>
        <div className="flex gap-2">
          {acts.authorize && <Button variant="success" onClick={() => setDialog("authorize")}>Authorize</Button>}
          {acts.retire && <Button variant="warning" onClick={() => setDialog("retire")}>Retire</Button>}
          {acts.delete && <Button variant="destructive" onClick={() => setDialog("delete")}>Delete draft</Button>}
        </div>
      </div>
      {area.state === "DRAFT" && !area.boundaries && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          This draft has no boundary. Draw one before it can be authorized.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3 rounded-lg border p-4">
            <h2 className="text-sm font-semibold">Details</h2>
            <div className="grid gap-1.5"><Label htmlFor="d-name">Operations name</Label>
              <Input id="d-name" value={name} disabled={!acts.edit} onChange={(e) => setName(e.target.value)} /></div>
            <div className="grid gap-1.5"><Label htmlFor="d-public">Public name</Label>
              <Input id="d-public" value={publicName} disabled={!acts.edit} onChange={(e) => setPublicName(e.target.value)} /></div>
            <div className="grid gap-1.5"><Label htmlFor="d-slug">Slug</Label>
              <Input id="d-slug" value={slug} disabled={!acts.edit} onChange={(e) => setSlug(e.target.value)} /></div>
            <div className="grid gap-1.5"><Label htmlFor="d-tz">Timezone</Label>
              <Input id="d-tz" value={timezone} disabled={!acts.edit} onChange={(e) => setTimezone(e.target.value)} /></div>
            {acts.edit && (
              <Button onClick={saveDetails} disabled={!dirty || busy !== null}>
                {busy === "details" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save details
              </Button>
            )}
          </section>

          <section className="flex flex-col gap-3 rounded-lg border p-4">
            <h2 className="text-sm font-semibold">Policy</h2>
            {([
              ["outletRegistrationEnabled", "Outlet registration", "Outlets may register at a point in this area (once it is authorized)."],
              ["externalPlatformDeliveryEnabled", "Platform delivery outside every area", "DailyBread couriers may deliver from here to points outside every marketplace area."],
              ["externalMerchantDeliveryEnabled", "Merchant delivery outside every area", "Merchants here may deliver themselves to points outside every marketplace area."],
            ] as const).map(([field, label, help]) => (
              <div key={field} className="flex items-start justify-between gap-3">
                <div><p className="text-sm font-medium">{label}</p><p className="text-xs text-muted-foreground">{help}</p></div>
                <Switch aria-label={label} checked={area[field]} disabled={!acts.editPolicy || busy !== null}
                  onCheckedChange={(v) => setPolicy(field, v)} />
              </div>
            ))}
          </section>
        </div>

        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Boundary</h2>
            {acts.editBoundary && !editing && (
              <Button variant="outline" size="sm" onClick={startEditing}><Pencil className="mr-2 h-3.5 w-3.5" />
                {area.boundaries ? "Edit boundary" : "Draw boundary"}</Button>
            )}
            {editing && (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(false)} disabled={busy !== null}>Cancel</Button>
                <Button size="sm" onClick={saveBoundary} disabled={busy !== null || !draft}>
                  {busy === "boundary" && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}Save boundary</Button>
              </div>
            )}
          </div>
          {editing && (
            <p className="text-xs text-muted-foreground">
              Drag a vertex to move it; use the polygon tool to add a shape and the bin to delete the selected one.
              Areas may share an edge but never overlap.
            </p>
          )}
          <DynamicAreaMap context={context} current={area.boundaries} editing={editing} draft={area.boundaries}
            draftVersion={pushV} onDraftChange={setDraft} onSelectArea={(id) => router.push(`/geography/markets/${id}`)}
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
              {dialog === "authorize" ? `Authorize ${area.name}?` : dialog === "retire" ? `Retire ${area.name}?` : `Delete the draft ${area.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {dialog === "authorize" && "DailyBread establishes a presence here. Outlet registration still needs its switch on. There is no un-authorize: an authorized area can only be retired."}
              {dialog === "retire" && "Retiring is final. The area stays in the history but no longer counts as a market, and its ground can be used by a new area."}
              {dialog === "delete" && "The draft is removed. Its history is kept."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="t-reason">Reason{dialog === "retire" ? "" : " (optional)"}</Label>
            <Textarea id="t-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </div>
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => { setDialog(null); setReason("") }} disabled={busy !== null}>Cancel</Button>
            <Button variant={dialog === "authorize" ? "success" : dialog === "retire" ? "warning" : "destructive"}
              onClick={confirmTransition} disabled={busy !== null || (dialog === "retire" && !reason.trim())}>
              {busy !== null && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {dialog === "authorize" ? "Authorize" : dialog === "retire" ? "Retire" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
