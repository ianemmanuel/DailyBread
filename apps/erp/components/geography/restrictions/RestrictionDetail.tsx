"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { GEOGRAPHIC_RESTRICTION_CATEGORIES } from "@repo/types/admin-app"
import type {
  GeographicRestriction, GeographicRestrictionCategory, GeographicRestrictionEffects, GeographicRestrictionRevision,
  ModifyGeographicRestrictionRequest,
} from "@repo/types/admin-app"
import { DynamicAreaMap } from "../markets/DynamicAreaMap"
import { AreaApiError, restrictionRequest } from "../markets/api"
import { RestrictionStateBadge } from "./RestrictionStateBadge"
import {
  CATEGORY_LABELS, EFFECT_LABELS, describeEffects, describeTarget, describeWindow, fmtUtc, isoToUtcInput, utcInputToIso,
} from "./restrictions"

interface Props {
  restriction: GeographicRestriction
  /** null: the history could not be read. */
  history    : GeographicRestrictionRevision[] | null
}

/**
 * One restriction. What may be done now (`actions`) and the state itself are
 * the server's, derived from its clock; this page never reads the time to
 * decide either. An expired or lifted restriction is read-only history.
 */
export function RestrictionDetail({ restriction: r, history }: Props) {
  const router = useRouter()
  const actions = r.actions
  const version = r.updatedAt
  const [mode, setMode] = useState<"modify" | "lift" | null>(null)
  const [busy, setBusy] = useState(false)

  const [category, setCategory] = useState<GeographicRestrictionCategory>(r.category)
  const [reason, setReason] = useState(r.reason)
  const [effects, setEffects] = useState<GeographicRestrictionEffects>(r.effects)
  const [startsAt, setStartsAt] = useState(isoToUtcInput(r.startsAt))
  const [ends, setEnds] = useState(r.endsAt !== null)
  const [endsAt, setEndsAt] = useState(isoToUtcInput(r.endsAt))
  const [note, setNote] = useState("")
  const [liftReason, setLiftReason] = useState("")

  async function submit<T>(fn: () => Promise<T>, ok: string, fail: string) {
    setBusy(true)
    try {
      await fn()
      toast.success(ok)
      setMode(null)
      router.refresh()
    } catch (e) {
      toast.error(fail, { description: e instanceof Error ? e.message : undefined })
      // A refusal means the server's row moved on (lifted, expired, edited): reload it.
      if (e instanceof AreaApiError && (e.status === 409 || e.status === 404)) router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const modify = () => {
    const body: ModifyGeographicRestrictionRequest = { expectedUpdatedAt: version, category, reason: reason.trim(), effects,
      // The inputs hold minutes: send a time only when the admin changed it, so an
      // untouched start or end keeps its exact value.
      ...((ends ? endsAt : "") !== isoToUtcInput(r.endsAt) ? { endsAt: ends ? utcInputToIso(endsAt) ?? null : null } : {}),
      ...(actions?.modifyStart && startsAt !== isoToUtcInput(r.startsAt) ? { startsAt: utcInputToIso(startsAt) } : {}),
      ...(note.trim() ? { changeReason: note.trim() } : {}),
    }
    return submit(() => restrictionRequest(`/${r.id}`, { method: "PATCH", body }), "Restriction updated", "Couldn't update the restriction")
  }
  const lift = () => submit(() => restrictionRequest(`/${r.id}/lift`, { method: "POST",
    body: { expectedUpdatedAt: version, reason: liftReason.trim() } }), r.state === "SCHEDULED" ? "Restriction cancelled" : "Restriction lifted", "Couldn't lift the restriction")

  const anyEffect = Object.values(effects).some(Boolean)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">{describeTarget(r)}</h1>
            <RestrictionStateBadge state={r.state} />
          </div>
          <p className="text-sm text-muted-foreground">{CATEGORY_LABELS[r.category]} · {r.country.name}</p>
        </div>
        {actions && (actions.modify || actions.lift) && (
          <div className="flex gap-2">
            {actions.modify && <Button variant="outline" onClick={() => setMode("modify")}>Modify</Button>}
            {actions.lift && (
              <Button variant="warning" onClick={() => setMode("lift")}>{r.state === "SCHEDULED" ? "Cancel restriction" : "Lift restriction"}</Button>
            )}
          </div>
        )}
      </div>

      {r.state === "EXPIRED" && <p className="rounded-md border px-3 py-2 text-sm text-muted-foreground">This restriction has expired. It is kept for history and cannot be changed.</p>}
      {r.state === "LIFTED" && (
        <p className="rounded-md border px-3 py-2 text-sm text-muted-foreground">
          Lifted {r.liftedAt ? fmtUtc(r.liftedAt) : ""}{r.liftReason ? `: ${r.liftReason}` : ""}. It is kept for history and cannot be changed.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,28rem)_1fr]">
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Target</dt>
            <dd>
              {r.operationalZone ? <Link className="hover:underline" href={`/geography/markets/${r.operationalZone.marketplaceAreaId}/zones/${r.operationalZone.id}`}>{describeTarget(r)}</Link>
                : r.marketplaceArea ? <Link className="hover:underline" href={`/geography/markets/${r.marketplaceArea.id}`}>{describeTarget(r)}</Link>
                : "A drawn shape"}
            </dd>
            <dt className="text-muted-foreground">Blocks</dt><dd>{describeEffects(r.effects)}</dd>
            <dt className="text-muted-foreground">When</dt><dd>{describeWindow(r)}</dd>
            <dt className="text-muted-foreground">Reason</dt><dd className="whitespace-pre-wrap">{r.reason}<span className="block text-xs text-muted-foreground">Internal: merchants and customers see generic wording.</span></dd>
          </dl>
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">History</h2>
            {history === null ? <p className="text-sm text-muted-foreground">History is unavailable right now.</p> : (
              <ul className="flex flex-col divide-y rounded-md border text-sm">
                {history.map((h) => (
                  <li key={h.id} className="px-3 py-2">
                    <span className="font-medium capitalize">{h.action}</span> by {h.actor.name || h.actor.email} · {fmtUtc(h.createdAt)}
                    {h.reason && <span className="block text-xs text-muted-foreground">{h.reason}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <DynamicAreaMap context={[]} restrictions={[{ id: r.id, name: describeTarget(r), state: r.state, geometry: r.geometry }]} className="h-[420px]" />
      </div>

      <AlertDialog open={mode === "modify"} onOpenChange={(o) => { if (!busy && !o) setMode(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Modify restriction</AlertDialogTitle>
            <AlertDialogDescription>The target cannot change; lift this one and create another for a different place.</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid max-h-[60vh] gap-3 overflow-y-auto">
            <div className="grid gap-1.5"><Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as GeographicRestrictionCategory)}>
                <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
                <SelectContent>{GEOGRAPHIC_RESTRICTION_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>)}</SelectContent>
              </Select></div>
            <div className="grid gap-1.5"><Label htmlFor="m-reason">Reason (internal)</Label>
              <Textarea id="m-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></div>
            <fieldset className="grid gap-2"><legend className="text-sm font-medium">What it blocks</legend>
              {(Object.keys(EFFECT_LABELS) as (keyof GeographicRestrictionEffects)[]).map((k) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={effects[k]} onChange={(e) => setEffects({ ...effects, [k]: e.target.checked })} />{EFFECT_LABELS[k]}
                </label>
              ))}</fieldset>
            {actions?.modifyStart && (
              <div className="grid gap-1"><Label htmlFor="m-start" className="text-xs">Starts (UTC)</Label>
                <Input id="m-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></div>
            )}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ends} onChange={(e) => setEnds(e.target.checked)} />End automatically</label>
            {ends && (
              <div className="grid gap-1"><Label htmlFor="m-end" className="text-xs">Ends (UTC)</Label>
                <Input id="m-end" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></div>
            )}
            <div className="grid gap-1.5"><Label htmlFor="m-note">{r.state === "ACTIVE" ? "Why you are changing it (required)" : "Note (optional)"}</Label>
              <Input id="m-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></div>
          </div>
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => setMode(null)} disabled={busy}>Cancel</Button>
            <Button onClick={modify} disabled={busy || !anyEffect || !reason.trim() || (ends && !endsAt) || (r.state === "ACTIVE" && !note.trim())}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save changes
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={mode === "lift"} onOpenChange={(o) => { if (!busy && !o) setMode(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{r.state === "SCHEDULED" ? "Cancel this restriction?" : "Lift this restriction?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {r.state === "SCHEDULED" ? "It has not started; it will never take effect." : "It stops applying at once."} This cannot be undone: a lifted
              restriction stays in the history and cannot be changed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-1.5"><Label htmlFor="l-reason">Reason</Label>
            <Textarea id="l-reason" value={liftReason} maxLength={500} onChange={(e) => setLiftReason(e.target.value)} /></div>
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => setMode(null)} disabled={busy}>Keep it</Button>
            <Button variant="warning" onClick={lift} disabled={busy || !liftReason.trim()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{r.state === "SCHEDULED" ? "Cancel restriction" : "Lift restriction"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
