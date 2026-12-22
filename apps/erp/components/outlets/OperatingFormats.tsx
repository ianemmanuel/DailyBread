"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Pencil, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { FormatStatus, OperatingFormat, OperatingFormatList } from "@/types/review.types"

const STATUS: Record<FormatStatus, { label: string; cls: string }> = {
  ACTIVE    : { label: "Active",     cls: "badge-success" },
  SUSPENDED : { label: "Suspended",  cls: "badge-warning" },
  DEPRECATED: { label: "Deprecated", cls: "badge-neutral" },
}

interface CountryOption { id: string; name: string }

async function send(url: string, method: string, body: object): Promise<string | null> {
  try {
    const res  = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    if (res.ok) return null
    const data = await res.json().catch(() => ({}))
    return data.errors?.[0] ? `${data.errors[0].field}: ${data.errors[0].message}` : data.message ?? "The change failed."
  } catch {
    return "Network error. Please try again."
  }
}

export function OperatingFormats({ data, countries }: { data: OperatingFormatList; countries: CountryOption[] }) {
  const [editing, setEditing] = useState<OperatingFormat | "new" | null>(null)
  return (
    <div className="space-y-4">
      {data.canManageCatalog && (
        <div className="flex justify-end">
          <Button type="button" size="sm" className="gap-1.5 rounded-full" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />New format</Button>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {data.formats.map((f) => (
          <article key={f.id} className="admin-card space-y-3">
            <header className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-foreground">{f.name}</h2>
                <p className="text-xs text-muted-foreground">{f.code}{f.outletCount !== undefined && ` · ${f.outletCount} ${f.outletCount === 1 ? "outlet" : "outlets"}`}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <span className={STATUS[f.status].cls}>{STATUS[f.status].label}</span>
                {data.canManageCatalog && (
                  <Button type="button" variant="ghost" size="icon" aria-label={`Edit ${f.name}`} onClick={() => setEditing(f)}><Pencil className="h-3.5 w-3.5" /></Button>
                )}
              </div>
            </header>
            {f.description && <p className="text-sm text-muted-foreground">{f.description}</p>}
            <Countries format={f} countries={countries} canManage={data.canManageCountries} />
          </article>
        ))}
      </div>
      {editing && <FormatSheet format={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Countries({ format, countries, canManage }: { format: OperatingFormat; countries: CountryOption[]; canManage: boolean }) {
  const router = useRouter()
  const [pending, setPending] = useState<string | null>(null)
  const on = new Set((format.countries ?? []).filter((c) => c.status === "ACTIVE").map((c) => c.id))

  if (!canManage) {
    const names = (format.countries ?? []).filter((c) => c.status === "ACTIVE").map((c) => c.name)
    return <p className="text-xs text-muted-foreground">{names.length ? `Offered in ${names.join(", ")}` : "Not offered in your countries"}</p>
  }

  async function toggle(c: CountryOption, enable: boolean) {
    setPending(c.id)
    const failed = await send(`/api/merchants/operating-formats/${format.id}/countries/${c.id}`, "PUT", { status: enable ? "ACTIVE" : "INACTIVE" })
    if (failed) toast.error("Not changed", { description: failed })
    else toast.success(enable ? `${format.name} is now offered in ${c.name}` : `${format.name} is no longer offered in ${c.name}`)
    router.refresh()
    setPending(null)
  }

  return (
    <ul className="space-y-1.5 border-t border-border/60 pt-3">
      {countries.map((c) => (
        <li key={c.id} className="flex items-center justify-between text-sm">
          <Label htmlFor={`${format.id}-${c.id}`} className="font-normal">{c.name}</Label>
          <Switch id={`${format.id}-${c.id}`} checked={on.has(c.id)} disabled={pending !== null} onCheckedChange={(v) => toggle(c, v)} />
        </li>
      ))}
    </ul>
  )
}

function FormatSheet({ format, onClose }: { format: OperatingFormat | null; onClose: () => void }) {
  const router = useRouter()
  const [code, setCode]     = useState("")
  const [name, setName]     = useState(format?.name ?? "")
  const [about, setAbout]   = useState(format?.description ?? "")
  const [status, setStatus] = useState<FormatStatus>(format?.status ?? "ACTIVE")
  const [error, setError]   = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const failed = format
      ? await send(`/api/merchants/operating-formats/${format.id}`, "PATCH", { name, description: about, status })
      : await send("/api/merchants/operating-formats", "POST", { code, name, description: about })
    setSaving(false)
    setError(failed)
    if (failed) return
    toast.success(format ? "Format updated" : "Format added")
    onClose()
    router.refresh()
  }

  return (
    <Sheet open onOpenChange={(o) => !o && !saving && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{format ? `Edit ${format.name}` : "New operating format"}</SheetTitle>
          <SheetDescription>
            {format ? "Outlets keep the format they were approved with, whatever its status." : "How an outlet trades. No country offers it until you switch it on there."}
          </SheetDescription>
        </SheetHeader>
        <form id="operating-format" onSubmit={submit} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {!format && (
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="format-code">Code *</Label>
              <Input id="format-code" required maxLength={50} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CLOUD_KITCHEN" className="rounded-xl text-sm" />
              <p className="text-xs text-muted-foreground">Permanent. Letters, digits and underscores.</p>
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="format-name">Name *</Label>
            <Input id="format-name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="format-about">Description</Label>
            <Textarea id="format-about" maxLength={500} value={about} onChange={(e) => setAbout(e.target.value)} className="min-h-20 text-sm" />
          </div>
          {format && (
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="format-status">Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as FormatStatus)}>
                <SelectTrigger id="format-status" className="w-full rounded-xl text-sm"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  {Object.entries(STATUS).map(([k, s]) => <SelectItem key={k} value={k}>{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
              {status !== "ACTIVE" && <p className="text-xs text-muted-foreground">New outlet applications can&apos;t choose it in any country.</p>}
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </form>
        <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
          <Button type="button" variant="outline" className="rounded-full" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="operating-format" className="gap-1.5 rounded-full" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
