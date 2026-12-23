"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Ban, CalendarClock, Camera, CheckCircle2, ClipboardCheck, Clock, Loader2, ShieldOff, UserCog, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DocumentViewer } from "@/components/documents/DocumentViewer"
import { shortDay } from "@/lib/documents/labels"
import { send } from "@/lib/api/send"
import type { AdminOutletInspectionRow, EligibleReviewer, OutletInspectionDetail, OutletInspectionStatus } from "@/types"

const STATUS: Record<OutletInspectionStatus, { label: string; cls: string; icon: typeof Clock }> = {
  SCHEDULED  : { label: "Scheduled",   cls: "badge-warning", icon: CalendarClock },
  IN_PROGRESS: { label: "In progress", cls: "badge-warning", icon: Clock },
  PASSED     : { label: "Passed",      cls: "badge-success", icon: CheckCircle2 },
  FAILED     : { label: "Failed",      cls: "badge-danger",  icon: XCircle },
  WAIVED     : { label: "Waived",      cls: "badge-neutral", icon: ShieldOff },
  CANCELLED  : { label: "Cancelled",   cls: "badge-neutral", icon: Ban },
}

type DialogKind = "schedule" | "reassign" | "waive" | "record" | "cancel" | "photos"
const ANYONE = "anyone"
const PHOTO_TYPES = "image/jpeg,image/png,image/webp"
const blank = { scheduledFor: "", inspector: ANYONE, notes: "", reason: "", validUntil: "", remediationDueAt: "", outcome: "PASS" as "PASS" | "FAIL", findings: "", failureReasons: "" }

interface Props {
  outletId          : string
  /** null: the list could not be loaded. */
  inspections       : AdminOutletInspectionRow[] | null
  canInspect        : boolean
  canWaive          : boolean
  inspectionRequired: boolean
}

/** An outlet's premises inspections. What the viewer may do with each comes from the server. */
export function OutletInspectionsPanel({ outletId, inspections, canInspect, canWaive, inspectionRequired }: Props) {
  const router  = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [dialog, setDialog]         = useState<DialogKind | null>(null)
  const [target, setTarget]         = useState<AdminOutletInspectionRow | null>(null)
  const [form, setForm]             = useState(blank)
  const [busy, setBusy]             = useState(false)
  const [error, setError]           = useState<string | null>(null)
  const [inspectors, setInspectors] = useState<EligibleReviewer[] | null>(null)
  const [detail, setDetail]         = useState<OutletInspectionDetail | null>(null)
  const [photo, setPhoto]           = useState<string | null>(null)

  const outletApi = `/api/merchants/outlets/${outletId}/inspections`
  const api       = (i: AdminOutletInspectionRow) => `/api/merchants/outlet-inspections/${i.id}`
  const active    = inspections?.find((i) => i.status === "SCHEDULED" || i.status === "IN_PROGRESS") ?? null
  const set       = (patch: Partial<typeof blank>) => setForm({ ...form, ...patch })

  async function open(kind: DialogKind, inspection: AdminOutletInspectionRow | null = null) {
    setDialog(kind); setTarget(inspection); setError(null); setPhoto(null)
    setForm({
      ...blank,
      inspector   : inspection?.inspectorAdminId ?? ANYONE,
      scheduledFor: kind === "reassign" && inspection?.scheduledFor ? inspection.scheduledFor.slice(0, 10) : "",
    })
    if (kind === "schedule" || kind === "reassign") {
      setInspectors(null)
      const res = await send<EligibleReviewer[]>(`${outletApi}/inspectors`)
      setInspectors(res.ok ? res.data : [])
      if (!res.ok) setError(res.message)
    }
    if ((kind === "record" || kind === "photos") && inspection) {
      setDetail(null)
      const res = await send<OutletInspectionDetail>(api(inspection))
      if (res.ok) setDetail(res.data)
      else setError(res.message)
    }
  }

  async function run(url: string, method: "POST" | "PATCH", body: object, done: string) {
    setBusy(true); setError(null)
    const res = await send(url, method, body)
    setBusy(false)
    if (!res.ok) {
      if (dialog) setError(res.message)
      else toast.error("The action failed", { description: res.message })
      return
    }
    toast.success(done)
    setDialog(null)
    router.refresh()
  }

  function submit() {
    if (dialog === "schedule") {
      return run(outletApi, "POST", {
        scheduledFor: form.scheduledFor || undefined, notes: form.notes.trim() || undefined,
        inspectorAdminId: form.inspector === ANYONE ? undefined : form.inspector,
      }, "Inspection scheduled")
    }
    if (dialog === "waive") return run(`${outletApi}/waive`, "POST", { reason: form.reason.trim(), validUntil: form.validUntil || undefined }, "Inspection waived")
    if (!target) return
    if (dialog === "reassign") return run(api(target), "PATCH", { inspectorAdminId: form.inspector, scheduledFor: form.scheduledFor || undefined, reason: takesOver ? form.reason.trim() : undefined }, "Inspection reassigned")
    if (dialog === "cancel") return run(`${api(target)}/cancel`, "POST", { reason: form.reason.trim() || undefined }, "Inspection cancelled")
    if (dialog === "record") {
      const pass = form.outcome === "PASS"
      return run(`${api(target)}/record`, "POST", {
        outcome: form.outcome, findings: form.findings.trim() || undefined, notes: form.notes.trim() || undefined,
        ...(pass
          ? { validUntil: form.validUntil || undefined }
          : { failureReasons: form.failureReasons.split("\n").map((s) => s.trim()).filter(Boolean), remediationDueAt: form.remediationDueAt || undefined }),
      }, pass ? "Recorded as passed" : "Recorded as failed")
    }
  }

  /** Each photo is uploaded, then sealed by the server; what is attached stays, even if a later one fails. */
  async function addPhotos(files: File[]) {
    if (!target) return
    setBusy(true); setError(null)
    for (const file of files) {
      const slot = await send<{ uploadUrl: string; uploadId: string }>(`${api(target)}/photos/presign`, "POST", { fileType: file.type, fileSize: file.size })
      if (!slot.ok) { setError(slot.message); break }
      const put = await fetch(slot.data.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file }).catch(() => null)
      if (!put?.ok) { setError(`${file.name} could not be uploaded.`); break }
      const added = await send(`${api(target)}/photos`, "POST", { uploadId: slot.data.uploadId })
      if (!added.ok) { setError(added.message); break }
    }
    const fresh = await send<OutletInspectionDetail>(api(target))
    if (fresh.ok) setDetail(fresh.data)
    setBusy(false)
    if (fileRef.current) fileRef.current.value = ""
  }

  // Another inspector's visit is not taken from them without a word.
  const takesOver = dialog === "reassign" && !!target?.capabilities.othersVisit && form.inspector !== target.inspectorAdminId
  const ready = !busy && (
    dialog === "waive"    ? form.reason.trim().length >= 10
    : dialog === "reassign" ? form.inspector !== ANYONE && (!takesOver || form.reason.trim().length >= 10)
    : dialog === "cancel"   ? !target?.capabilities.othersVisit || form.reason.trim().length >= 10
    : dialog === "record"   ? form.outcome === "PASS" || !!form.failureReasons.trim()
    : true)
  const pill = "gap-1.5 rounded-full"

  const COPY: Record<Exclude<DialogKind, "photos">, { title: string; about: string; button: string; danger?: boolean }> = {
    schedule: { title: "Schedule a premises inspection", about: "The merchant is told the date and asked to have the premises ready.", button: "Schedule" },
    reassign: { title: "Change the inspector or date", about: "Only while the inspection has not started.", button: "Save" },
    waive   : { title: "Waive the inspection", about: "The outlet counts as inspected without a visit. The merchant is not told why.", button: "Waive" },
    record  : { title: "Record the outcome", about: "This is final: the outcome and its photos cannot be changed afterwards. The merchant sees the findings.", button: "Save outcome" },
    cancel  : { title: "Cancel this inspection", about: "The merchant is told the visit was called off.", button: "Cancel inspection", danger: true },
  }
  const copy = dialog && dialog !== "photos" ? COPY[dialog] : null

  const day = (id: "scheduledFor" | "validUntil" | "remediationDueAt", label: string) => (
    <div className="space-y-1.5">
      <Label className="text-xs" htmlFor={`ins-${id}`}>{label}</Label>
      <Input id={`ins-${id}`} type="date" value={form[id]} onChange={(e) => set({ [id]: e.target.value })} className="rounded-xl text-sm" />
    </div>
  )
  const words = (id: "notes" | "reason" | "findings" | "failureReasons", label: string, placeholder?: string) => (
    <div className="space-y-1.5">
      <Label className="text-xs" htmlFor={`ins-${id}`}>{label}</Label>
      <Textarea id={`ins-${id}`} value={form[id]} placeholder={placeholder} onChange={(e) => set({ [id]: e.target.value })} className="min-h-16 text-sm" />
    </div>
  )

  return (
    <div className="admin-card space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Premises inspections</h2>
        <div className="flex items-center gap-1.5">
          {canInspect && inspections && !active && <Button type="button" size="sm" className={pill} onClick={() => open("schedule")}><CalendarClock className="h-3.5 w-3.5" />Schedule</Button>}
          {canWaive && inspections && inspectionRequired && active?.status !== "IN_PROGRESS" && <Button type="button" size="sm" variant="outline" className={pill} onClick={() => open("waive")}><ShieldOff className="h-3.5 w-3.5" />Waive</Button>}
        </div>
      </div>

      {!inspectionRequired && <p className="text-xs text-muted-foreground">This country does not require an inspection here. One recorded anyway is for information.</p>}
      {!inspections && <p className="text-sm text-destructive">The inspections could not be loaded. Reload the page.</p>}
      {inspections?.length === 0 && <p className="text-xs text-muted-foreground">No inspections yet.</p>}

      <ul className="space-y-2">
        {inspections?.map((i) => {
          const { label, cls, icon: Icon } = STATUS[i.status]
          const can = i.capabilities
          return (
            <li key={i.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border px-3.5 py-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 space-y-1 text-xs text-muted-foreground">
                  <p className="flex flex-wrap items-center gap-1.5">
                    <span className={cls}>{label}</span>
                    {i.scheduledFor && <span>for {shortDay(i.scheduledFor)}</span>}
                    {i.completedAt && <span>· completed {shortDay(i.completedAt)}</span>}
                    {i.validUntil && <span>· valid until {shortDay(i.validUntil)}</span>}
                  </p>
                  {i.status !== "WAIVED" && <p>Inspector: {i.inspectorName ?? "anyone who may inspect"}</p>}
                  {i.findings && <p className="text-foreground">{i.findings}</p>}
                  {i.failureReasons.length > 0 && <p className="text-destructive">Failed: {i.failureReasons.join("; ")}</p>}
                  {i.remediationDueAt && <p>To be put right by {shortDay(i.remediationDueAt)}</p>}
                  {i.waiveReason && <p>Waived{i.decidedByName ? ` by ${i.decidedByName}` : ""}: {i.waiveReason}</p>}
                  {i.notes && <p>Internal: {i.notes}</p>}
                  {i.photoCount > 0 && (
                    <button type="button" className="inline-flex items-center gap-1 hover:text-primary" onClick={() => open("photos", i)}>
                      <Camera className="h-3 w-3" />{i.photoCount} photo{i.photoCount === 1 ? "" : "s"}
                    </button>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                {can.canStart && <Button type="button" size="sm" className={pill} disabled={busy} onClick={() => run(`${api(i)}/start`, "POST", {}, "Inspection started")}>Start</Button>}
                {can.canRecord && <Button type="button" size="sm" className={pill} onClick={() => open("record", i)}><ClipboardCheck className="h-3.5 w-3.5" />Record outcome</Button>}
                {can.canReassign && <Button type="button" size="sm" variant="outline" className={pill} onClick={() => open("reassign", i)}><UserCog className="h-3.5 w-3.5" />Change</Button>}
                {can.canCancel && <Button type="button" size="sm" variant="outline" className={pill} onClick={() => open("cancel", i)}>Cancel</Button>}
              </div>
            </li>
          )
        })}
      </ul>

      <Dialog open={dialog !== null} onOpenChange={(o) => { if (!o && !busy) { setDialog(null); router.refresh() } }}>
        <DialogContent className="rounded-2xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{copy?.title ?? "Inspection photos"}</DialogTitle>
            <DialogDescription>{copy?.about ?? "Each photo you open is recorded."}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            {(dialog === "schedule" || dialog === "reassign") && (
              <>
                {day("scheduledFor", dialog === "schedule" ? "Date (optional)" : "Date (empty: unchanged)")}
                <div className="space-y-1.5">
                  <Label className="text-xs" htmlFor="ins-inspector">Inspector</Label>
                  <Select value={form.inspector} onValueChange={(inspector) => set({ inspector })} disabled={!inspectors || (dialog === "reassign" && !target?.capabilities.canChangeInspector)}>
                    <SelectTrigger id="ins-inspector" className="w-full rounded-xl text-sm"><SelectValue placeholder="Select an inspector…" /></SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value={ANYONE} disabled={dialog === "reassign"}>{inspectors ? "Whoever starts it" : "Loading inspectors…"}</SelectItem>
                      {inspectors?.map((a) => <SelectItem key={a.id} value={a.id}>{a.firstName} {a.lastName}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {dialog === "reassign" && !target?.capabilities.canChangeInspector && <p className="text-xs text-muted-foreground">This is another inspector&apos;s visit: you can move its date, not give it to somebody else.</p>}
                {takesOver && words("reason", `Reason * (this is ${target?.inspectorName ?? "another inspector"}'s visit)`, "At least 10 characters")}
                {dialog === "schedule" && words("notes", "Internal notes (optional)", "Never shown to the merchant")}
              </>
            )}
            {dialog === "waive" && <>{words("reason", "Reason *", "At least 10 characters")}{day("validUntil", "Until (optional)")}</>}
            {dialog === "cancel" && (target?.capabilities.othersVisit
              ? words("reason", `Reason * (this is ${target.inspectorName ?? "another inspector"}'s visit)`, "At least 10 characters")
              : words("reason", "Reason (optional)"))}
            {dialog === "record" && (
              <>
                <div className="flex gap-2">
                  {(["PASS", "FAIL"] as const).map((o) => (
                    <Button key={o} type="button" aria-pressed={form.outcome === o} className="flex-1 rounded-full" onClick={() => set({ outcome: o })}
                      variant={form.outcome !== o ? "outline" : o === "PASS" ? "default" : "destructive"}>{o === "PASS" ? "Pass" : "Fail"}</Button>
                  ))}
                </div>
                {words("findings", "Findings (the merchant sees these)")}
                {form.outcome === "FAIL" && <>{words("failureReasons", "What failed * (one per line)", "e.g. No hand-washing station")}{day("remediationDueAt", "To be put right by (optional)")}</>}
                {form.outcome === "PASS" && day("validUntil", "Valid until (optional)")}
                {words("notes", "Internal notes (optional)", "Never shown to the merchant")}
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">{detail ? `${detail.photos.length} photo${detail.photos.length === 1 ? "" : "s"} attached. An attached photo cannot be removed.` : "Loading photos…"}</p>
                  <Button type="button" size="sm" variant="outline" className={pill} disabled={busy} onClick={() => fileRef.current?.click()}><Camera className="h-3.5 w-3.5" />Add photos</Button>
                  <input ref={fileRef} type="file" accept={PHOTO_TYPES} multiple hidden onChange={(e) => e.target.files?.length && addPhotos(Array.from(e.target.files))} />
                </div>
              </>
            )}
            {dialog === "photos" && target && (
              <>
                {!detail && !error && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />}
                <div className="flex flex-wrap gap-1.5">
                  {detail?.photos.map((p, n) => (
                    <Button key={p.id} type="button" size="sm" variant={photo === p.id ? "default" : "outline"} className="rounded-full" onClick={() => setPhoto(p.id)}>Photo {n + 1}</Button>
                  ))}
                </div>
                {photo && <DocumentViewer key={photo} linkUrl={`${api(target)}/photos/${photo}/signed-url`} name="Inspection photo" />}
              </>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          {copy && (
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-full" disabled={busy} onClick={() => setDialog(null)}>Close</Button>
              <Button type="button" variant={copy.danger ? "destructive" : "default"} className={pill} disabled={!ready} onClick={submit}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}{copy.button}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
