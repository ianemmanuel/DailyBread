"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import type { MarketplaceArea, OperationalZone } from "@repo/types/admin-app"
import { AreaApiError, zoneRequest } from "../api"
import { ZoneStateBadge } from "./ZoneStateBadge"
import { CAPABILITY_LABELS, NOT_ACTIVE_WARNING } from "./capabilities"

interface Props {
  area    : MarketplaceArea
  /** null: the zones could not be read (permission or backend). */
  zones   : OperationalZone[] | null
  canWrite: boolean
}

/**
 * The area's operational zones: the launchable units (ADR-0003 §2.5). A zone
 * starts as a draft, optionally copying the area's boundary; its capabilities
 * and its activation are set on the zone's own page.
 */
export function ZonesPanel({ area, zones, canWrite }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [publicName, setPublicName] = useState("")
  const [fromArea, setFromArea] = useState(true)
  const [busy, setBusy] = useState(false)

  const canCreate = canWrite && area.state !== "RETIRED"
  const live = (zones ?? []).filter((z) => z.state !== "RETIRED")
  const nothingActive = area.state === "AUTHORIZED" && !live.some((z) => z.state === "ACTIVE")

  async function create() {
    setBusy(true)
    try {
      const z = await zoneRequest<OperationalZone>("", { method: "POST", body: {
        marketplaceAreaId: area.id, name: name.trim(), publicName: publicName.trim(),
        ...(fromArea && area.boundaries ? { fromAreaBoundary: true } : {}),
      } })
      toast.success("Zone created as a draft")
      setOpen(false)
      router.push(`/geography/markets/${area.id}/zones/${z.id}`)
    } catch (e) {
      toast.error("Couldn't create the zone", { description: e instanceof Error ? e.message : undefined })
      if (e instanceof AreaApiError && (e.status === 409 || e.status === 404)) router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Operational zones</h2>
        {canCreate && (
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Plus className="mr-2 h-3.5 w-3.5" />New zone</Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        A zone is the smallest part of this market that can be launched on its own. Capabilities are set per zone, and
        none is inherited from the area.
      </p>
      {nothingActive && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          No zone is active yet, so nothing in this area can take orders. Create a zone (from the area boundary to launch the whole market) and activate it.
        </p>
      )}
      {zones === null ? (
        <p className="text-sm text-muted-foreground">Zones are unavailable right now.</p>
      ) : zones.length === 0 ? (
        <p className="text-sm text-muted-foreground">No zones yet.</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {zones.map((z) => {
            const on = (Object.keys(CAPABILITY_LABELS) as (keyof typeof CAPABILITY_LABELS)[]).filter((k) => z.capabilities[k])
            return (
              <li key={z.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="flex flex-col gap-0.5">
                  <Link href={`/geography/markets/${area.id}/zones/${z.id}`} className="text-sm font-medium hover:underline">{z.name}</Link>
                  <span className="text-xs text-muted-foreground">
                    {on.length ? on.map((k) => CAPABILITY_LABELS[k]).join(" · ") : "No capabilities on"}
                  </span>
                  {z.state === "DRAFT" && z.boundaries && <span className="text-xs text-amber-800">{NOT_ACTIVE_WARNING}</span>}
                </div>
                <ZoneStateBadge state={z.state} />
              </li>
            )
          })}
        </ul>
      )}

      <AlertDialog open={open} onOpenChange={(o) => { if (!busy) setOpen(o) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>New operational zone in {area.name}</AlertDialogTitle>
            <AlertDialogDescription>
              The zone starts as a draft with every capability off. Activate it when it is ready to launch.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5"><Label htmlFor="z-name">Operations name</Label>
              <Input id="z-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></div>
            <div className="grid gap-1.5"><Label htmlFor="z-public">Public name</Label>
              <Input id="z-public" value={publicName} maxLength={120} onChange={(e) => setPublicName(e.target.value)} /></div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={fromArea && !!area.boundaries} disabled={!area.boundaries}
                onChange={(e) => setFromArea(e.target.checked)} />
              <span>
                Start from the area boundary
                <span className="block text-xs text-muted-foreground">
                  {area.boundaries ? "The zone covers the whole area; one zone launches the whole market. Otherwise draw it afterwards." : "The area has no boundary yet."}
                </span>
              </span>
            </label>
          </div>
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={create} disabled={busy || !name.trim() || !publicName.trim()}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create zone
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
