"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowUp, Loader2, Pencil, Plus, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet"
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
} from "@/components/ui/alert-dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { send } from "@/lib/api/send"
import type { PlatformEntry } from "@/types"

/*
 * A list every country shares: item types, dish types, or allergens. Merchants choose from
 * it. An entry is withdrawn, never deleted, because items name it. canManage is
 * the server's answer.
 */

const KINDS = {
  "item-types": {
    singular: "item type", usedBy: "Items", example: "Drink", described: false,
    withdraw: "Merchants can no longer choose it. Items that already have it keep it until they are edited.",
  },
  "dish-types": {
    singular: "dish type", usedBy: "Items", example: "Soup", described: true,
    withdraw: "Merchants can no longer choose it, and customers can no longer filter by it. Items that already have it keep it until they are edited, and are sold as before.",
  },
  allergens: {
    singular: "allergen", usedBy: "Countries", example: "Milk", described: true,
    withdraw: "Merchants can no longer declare it. Items that already declare it still show it. An allergen on a country's list has to come off that list first.",
  },
} as const

type Editing = PlatformEntry | "new" | null

export function PlatformList({ kind, entries, canManage }: { kind: keyof typeof KINDS; entries: PlatformEntry[]; canManage: boolean }) {
  const router = useRouter()
  const meta = KINDS[kind]
  const [editing, setEditing]         = useState<Editing>(null)
  const [withdrawing, setWithdrawing] = useState<PlatformEntry | null>(null)
  const [pending, setPending]         = useState(false)

  async function setStatus(entry: PlatformEntry, status: PlatformEntry["status"]) {
    setPending(true)
    const r = await send(`/api/catalogue/${kind}/${entry.id}`, "PATCH", { status, expectedUpdatedAt: entry.updatedAt })
    setPending(false)
    if (r.ok) toast.success(status === "ACTIVE" ? `${entry.name} is available again` : `${entry.name} withdrawn`)
    else toast.error(r.message)
    if (r.ok || r.code === "CATALOGUE_CHANGED") { setWithdrawing(null); router.refresh() }
  }

  /** Moves one up. The whole list is sent, with the one it was read as. */
  async function moveUp(at: number) {
    const was = entries.map((e) => e.id)
    const ids = was.with(at - 1, was[at]!).with(at, was[at - 1]!)
    setPending(true)
    const r = await send(`/api/catalogue/${kind}/order`, "PUT", { ids, expectedIds: was })
    setPending(false)
    if (!r.ok) toast.error(r.message)
    if (r.ok || r.code === "CATALOGUE_CHANGED") router.refresh()
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">The platform&apos;s list</h2>
        {canManage && (
          <Button type="button" size="sm" className="gap-2" onClick={() => setEditing("new")}>
            <Plus className="size-4" />Add {meta.singular}
          </Button>
        )}
      </div>

      <div className="admin-card overflow-x-auto p-0">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/30 hover:bg-muted/30">
              <TableHead className="text-xs uppercase tracking-wide">Name</TableHead>
              <TableHead className="text-xs uppercase tracking-wide">{meta.usedBy}</TableHead>
              <TableHead className="text-xs uppercase tracking-wide">Status</TableHead>
              {canManage && <TableHead><span className="sr-only">Actions</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((e, at) => (
              <TableRow key={e.id} className="hover:bg-muted/10">
                <TableCell>
                  <p className="text-sm font-medium text-foreground">{e.name}</p>
                  {e.description && <p className="text-xs text-muted-foreground">{e.description}</p>}
                </TableCell>
                <TableCell className="text-sm tabular-nums text-foreground">{e.usedBy}</TableCell>
                <TableCell>
                  <span className={e.status === "ACTIVE" ? "badge-success" : "badge-neutral"}>{e.status === "ACTIVE" ? "Active" : "Withdrawn"}</span>
                </TableCell>
                {canManage && (
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1.5">
                      {kind === "dish-types" && at > 0 && (
                        <Button type="button" size="icon-sm" variant="ghost" disabled={pending} aria-label={`Move ${e.name} up`} onClick={() => moveUp(at)}>
                          <ArrowUp className="size-3.5" />
                        </Button>
                      )}
                      <Button type="button" size="sm" variant="ghost" className="gap-1.5" aria-label={`Edit ${e.name}`} onClick={() => setEditing(e)}>
                        <Pencil className="size-3.5" />Edit
                      </Button>
                      {e.status === "ACTIVE" ? (
                        <Button type="button" size="sm" variant="outline" disabled={pending} aria-label={`Withdraw ${e.name}`} onClick={() => setWithdrawing(e)}>Withdraw</Button>
                      ) : (
                        <Button type="button" size="sm" variant="outline" disabled={pending} aria-label={`Restore ${e.name}`} onClick={() => setStatus(e, "ACTIVE")}>Restore</Button>
                      )}
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {entries.length === 0 && <p className="p-5 text-sm text-muted-foreground">Nothing on this list yet, so merchants have nothing to choose.</p>}
      </div>
      {!canManage && <p className="text-xs text-muted-foreground">Every country shares this list, so only a global admin changes it.</p>}

      <EntrySheet key={editing === null ? "closed" : editing === "new" ? "new" : editing.id} kind={kind} entry={editing} onClose={() => setEditing(null)} />

      <AlertDialog open={withdrawing !== null} onOpenChange={(o) => !pending && !o && setWithdrawing(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Withdraw {withdrawing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>{meta.withdraw}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setWithdrawing(null)}>Cancel</Button>
            <Button type="button" variant="warning" disabled={pending} onClick={() => withdrawing && setStatus(withdrawing, "DEPRECATED")}>
              {pending && <Loader2 className="size-4 animate-spin" />}Withdraw
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

/** Mounted afresh for each entry, so a cancelled edit never reappears. */
function EntrySheet({ kind, entry, onClose }: { kind: keyof typeof KINDS; entry: Editing; onClose: () => void }) {
  const router = useRouter()
  const meta = KINDS[kind]
  const was  = entry === "new" ? null : entry
  const [name, setName]               = useState(was?.name ?? "")
  const [code, setCode]               = useState("")
  const [description, setDescription] = useState(was?.description ?? "")
  const [position, setPosition]       = useState(String(was?.position ?? ""))
  const [saving, setSaving]           = useState(false)
  const [error, setError]             = useState<string | null>(null)

  // Dish types are ordered in the list itself.
  const placed = was !== null && kind !== "dish-types"
  const ready  = name.trim() !== "" && (was ? !placed || /^\d+$/.test(position.trim()) : code.trim() !== "")

  async function save() {
    setSaving(true); setError(null)
    const words = { name: name.trim(), ...(meta.described && { description: description.trim() }) }
    const r = was
      ? await send(`/api/catalogue/${kind}/${was.id}`, "PATCH", { ...words, ...(placed && { position: Number(position) }), expectedUpdatedAt: was.updatedAt })
      : await send(`/api/catalogue/${kind}`, "POST", { ...words, code: code.trim() })
    setSaving(false)
    // A refusal keeps the sheet and what was typed; a stale one says to reload.
    if (!r.ok) { setError(r.message); return }
    toast.success(was ? `${words.name} saved` : `${words.name} added`)
    onClose()
    router.refresh()
  }

  return (
    <Sheet open={entry !== null} onOpenChange={(o) => !o && !saving && onClose()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle className="text-base">{was ? `Edit ${meta.singular}` : `New ${meta.singular}`}</SheetTitle>
          <SheetDescription className="text-xs">
            {was ? "A new name shows everywhere this is used." : "Merchants in every country can choose it as soon as you add it."}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <div className="space-y-1.5">
            <Label htmlFor="entry-name">Name <span className="text-destructive">*</span></Label>
            <Input id="entry-name" value={name} maxLength={60} placeholder={`e.g. ${meta.example}`} onChange={(e) => setName(e.target.value)} />
          </div>
          {placed ? (
            <div className="space-y-1.5">
              <Label htmlFor="entry-position">Position</Label>
              <Input id="entry-position" value={position} inputMode="numeric" onChange={(e) => setPosition(e.target.value)} />
              <p className="text-xs text-muted-foreground">Lower numbers come first when a merchant chooses.</p>
            </div>
          ) : !was && (
            <div className="space-y-1.5">
              <Label htmlFor="entry-code">Code <span className="text-destructive">*</span></Label>
              <Input id="entry-code" value={code} maxLength={50} placeholder={`e.g. ${meta.example.toUpperCase()}`} onChange={(e) => setCode(e.target.value)} />
              <p className="text-xs text-muted-foreground">Letters, digits and underscores. It never changes, so a later rename is safe.</p>
            </div>
          )}
          {meta.described && (
            <div className="space-y-1.5">
              <Label htmlFor="entry-description">Description</Label>
              <Textarea id="entry-description" value={description} maxLength={300} rows={3} onChange={(e) => setDescription(e.target.value)} />
              <p className="text-xs text-muted-foreground">What it covers, for the merchant choosing it.</p>
            </div>
          )}
          {was && <p className="text-xs text-muted-foreground">Code: {was.code}</p>}
        </div>
        <SheetFooter className="gap-2 border-t border-border px-5 py-4">
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" disabled={saving} onClick={onClose}>Cancel</Button>
            <Button type="button" className="flex-1 gap-2" disabled={saving || !ready} onClick={save}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {was ? "Save changes" : `Add ${meta.singular}`}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
