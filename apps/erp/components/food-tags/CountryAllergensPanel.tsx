"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter,
} from "@/components/ui/alert-dialog"
import { send } from "@/lib/api/send"
import type { CountryAllergens, PlatformEntry } from "@/types"

/*
 * Which allergens one country's law asks merchants to declare, and whether
 * someone has approved that list, with the source they relied on. Until then
 * the page says so plainly. The approval is of exactly the list on screen, and
 * a changed list is no longer approved.
 */

const SOURCE_MIN = 10

export function CountryAllergensPanel({ data, platform }: { data: CountryAllergens; platform: PlatformEntry[] }) {
  const router  = useRouter()
  const current = data.allergens.map((a) => a.id)
  const [chosen, setChosen]   = useState<ReadonlySet<string>>(() => new Set(current))
  const [source, setSource]   = useState("")
  const [open, setOpen]       = useState(false)
  const [pending, setPending] = useState(false)

  const { name } = data.country
  const changed  = chosen.size !== current.length || current.some((id) => !chosen.has(id))

  async function write(path: string, method: "PUT" | "POST", body: unknown, success: string) {
    setPending(true)
    const r = await send(`/api/catalogue/countries/${data.country.id}/allergens${path}`, method, body)
    setPending(false)
    if (r.ok) toast.success(success)
    else toast.error(r.message)
    // Changed meanwhile: show the list as it is now rather than approve or overwrite one nobody read.
    if (r.ok || r.code === "CATALOGUE_CHANGED") { setOpen(false); router.refresh() }
  }

  const toggle = (id: string, on: boolean) => setChosen((was) => {
    const next = new Set(was)
    if (on) next.add(id)
    else next.delete(id)
    return next
  })

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-foreground">{name}</h2>
      <div className="admin-card space-y-4">
        {data.approval ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-success/30 bg-success-bg px-3 py-2.5 text-sm text-foreground">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <div>
              <p className="font-medium">Approved by {data.approval.approvedBy.name} on {new Date(data.approval.approvedAt).toLocaleDateString()}</p>
              <p className="whitespace-pre-line">Source: {data.approval.source}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-bg px-3 py-2.5 text-sm text-foreground">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="font-medium">Not approved for {name}</p>
              <p>
                {data.usesPlatformList
                  ? "This country has no list of its own. Merchants declare from the platform's whole list, and nobody has confirmed what the law here asks for."
                  : "Merchants declare from the list below, and nobody has confirmed that it is what the law here asks for."}
              </p>
            </div>
          </div>
        )}

        <fieldset disabled={!data.canManage || pending} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="mb-2 text-xs text-muted-foreground">Allergens merchants in {name} declare</legend>
          {platform.filter((a) => a.status === "ACTIVE" || current.includes(a.id)).map((a) => (
            <Label key={a.id} className="flex items-center gap-2 text-sm font-normal text-foreground">
              <Checkbox checked={chosen.has(a.id)} disabled={!data.canManage || pending} aria-label={a.name} onCheckedChange={(on) => toggle(a.id, on === true)} />
              {a.name}
            </Label>
          ))}
        </fieldset>

        <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
          {data.canManage && (
            <Button
              type="button" disabled={pending || !changed}
              onClick={() => write("", "PUT", { allergenIds: [...chosen], expectedAllergenIds: current }, `${name}'s allergens saved`)}
            >
              {pending && <Loader2 className="size-4 animate-spin" />}Save list
            </Button>
          )}
          {data.canApprove && !data.approval && (
            <Button type="button" variant="success" disabled={pending || changed || current.length === 0} onClick={() => { setSource(""); setOpen(true) }}>
              Approve list
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            {changed
              ? data.approval ? "Saving ends the approval: the new list needs its own." : "Save the list before it is approved."
              : !data.approval && data.canApprove && current.length === 0 ? "Choose the country's allergens before you approve its list."
              : !data.canManage ? "You can read this list but not change it." : null}
          </p>
        </div>
      </div>

      <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Approve the allergens for {name}</AlertDialogTitle>
            <AlertDialogDescription>
              You confirm that the law in {name} asks for exactly these: {data.allergens.map((a) => a.name).join(", ")}. Your name and the source are recorded.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="allergen-source" className="text-xs">Source you relied on *</Label>
            <Textarea
              id="allergen-source" value={source} maxLength={1000} className="min-h-24 text-sm"
              placeholder="The law or regulation, its section, and where you read it" onChange={(e) => setSource(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">At least {SOURCE_MIN} characters.</p>
          </div>
          <AlertDialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              type="button" variant="success" disabled={pending || source.trim().length < SOURCE_MIN}
              onClick={() => write("/approve", "POST", { source: source.trim(), allergenIds: current }, `${name}'s allergens approved`)}
            >
              {pending && <Loader2 className="size-4 animate-spin" />}Approve
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
