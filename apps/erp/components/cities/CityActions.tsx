"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Power, PowerOff, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
} from "@/components/ui/alert-dialog"
import type { City } from "@repo/types/admin-app"
import { cityErrorMessage, isStaleWrite, type CityErrorBody } from "@/lib/cities/city-errors"

interface Props {
  /** `updatedAt` is the optimistic-lock version every write sends back as `expectedUpdatedAt`. */
  city      : Pick<City, "id" | "name" | "latitude" | "longitude" | "status" | "updatedAt">
  /** The viewer's permission AND the city's own `actions` from Go (a MARKET-scoped admin reads only). */
  canWrite  : boolean
}

/**
 * Edit + activate/deactivate for one city, against the Go backend
 * (/api/geography/cities/:id). A city has a name and an optional map centre only:
 * no slug, code or timezone (Go ADR-0003 §2.3). Every write sends the
 * `updatedAt` the form was opened against as `expectedUpdatedAt`; a stale one is
 * a 409 that is explained and the page is refreshed so the admin sees what changed.
 *
 * The edit form is seeded from the latest `city` each time it OPENS, together with
 * the version it was seeded from (`baseVersion`). If the city changes underneath an
 * open form (the page refreshed after another admin's write), the form is not
 * overwritten while the admin types: it says so, refuses to save, and offers
 * "Load latest values". So an old value is never re-sent under a newer version.
 */
export function CityActions({ city, canWrite }: Props) {
  const router = useRouter()
  const [editOpen, setEditOpen]     = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [pending, setPending]       = useState(false)
  const [formError, setFormError]   = useState<string | null>(null)

  const [name, setName]         = useState(city.name)
  const [latitude, setLatitude] = useState(city.latitude?.toString() ?? "")
  const [longitude, setLongitude] = useState(city.longitude?.toString() ?? "")
  const [baseVersion, setBaseVersion] = useState(city.updatedAt)
  const [deactivateReason, setDeactivateReason] = useState("")

  /** Seed the edit form from the latest city and pin the version it came from. */
  function seedEditForm() {
    setName(city.name)
    setLatitude(city.latitude?.toString() ?? "")
    setLongitude(city.longitude?.toString() ?? "")
    setBaseVersion(city.updatedAt)
    setFormError(null)
  }
  function openEdit() {
    seedEditForm()
    setEditOpen(true)
  }

  if (!canWrite) return null

  const isActive = city.status === "ACTIVE"
  // The page refreshed under an open form: what is typed is based on an older version.
  const outdated = editOpen && city.updatedAt !== baseVersion
  const action   = isActive ? "deactivate" : "activate"

  async function toggleStatus() {
    if (isActive && !deactivateReason.trim()) {
      toast.error("A reason is required to deactivate a city")
      return
    }
    setPending(true)
    try {
      const res = await fetch(`/api/geography/cities/${city.id}/${action}`, {
        method : "POST",
        headers: { "Content-Type": "application/json" },
        body   : JSON.stringify(isActive
          ? { expectedUpdatedAt: city.updatedAt, reason: deactivateReason.trim() }
          : { expectedUpdatedAt: city.updatedAt }),
      })
      const data = (await res.json().catch(() => null)) as CityErrorBody | null
      if (res.ok) {
        toast.success(isActive ? "City deactivated" : "City activated")
        setStatusOpen(false)
        setDeactivateReason("")
        router.refresh()
      } else {
        toast.error(isStaleWrite(data) ? "City changed" : "Action failed", { description: cityErrorMessage(data, "Please try again.") })
        if (isStaleWrite(data)) { setStatusOpen(false); router.refresh() }
      }
    } catch {
      toast.error("Network error", { description: "Please try again." })
    } finally {
      setPending(false)
    }
  }

  async function saveEdit() {
    setFormError(null)
    if (!name.trim()) { setFormError("Name is required."); return }

    setPending(true)
    try {
      const res = await fetch(`/api/geography/cities/${city.id}`, {
        method : "PATCH",
        headers: { "Content-Type": "application/json" },
        body   : JSON.stringify({
          expectedUpdatedAt: baseVersion,
          name             : name.trim(),
          latitude         : latitude.trim()  ? Number(latitude)  : undefined,
          longitude        : longitude.trim() ? Number(longitude) : undefined,
        }),
      })
      const data = (await res.json().catch(() => null)) as CityErrorBody | null
      if (res.ok) {
        toast.success("City updated")
        setEditOpen(false)
        router.refresh()
      } else {
        if (isStaleWrite(data)) {
          // Close, explain, and refresh the page; reopening seeds from the latest values.
          toast.error("City changed", { description: cityErrorMessage(data, "") })
          setFormError(null)
          setEditOpen(false)
          router.refresh()
        } else {
          setFormError(cityErrorMessage(data, "Failed to update city."))
        }
      }
    } catch {
      setFormError("Network error. Please try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="flex items-center justify-end gap-1.5">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
        onClick={openEdit}
        aria-label={`Edit ${city.name}`}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={[
          "h-8 w-8 rounded-full",
          isActive ? "text-muted-foreground hover:bg-destructive-bg hover:text-destructive" : "text-muted-foreground hover:bg-success-bg hover:text-success",
        ].join(" ")}
        onClick={() => setStatusOpen(true)}
        aria-label={isActive ? `Deactivate ${city.name}` : `Activate ${city.name}`}
      >
        {isActive ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
      </Button>

      {/* Activate/deactivate confirm */}
      <AlertDialog open={statusOpen} onOpenChange={(o) => { setStatusOpen(o); if (!o) setDeactivateReason("") }}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <div className={`icon-badge h-11 w-11 ${isActive ? "icon-badge-danger" : "icon-badge-success"}`}>
              {isActive ? <PowerOff className="h-5 w-5" /> : <Power className="h-5 w-5" />}
            </div>
            <AlertDialogTitle>{isActive ? "Deactivate" : "Activate"} {city.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {isActive
                ? "Outlets in this city become unreachable for new orders until it's reactivated."
                : "This city becomes available for merchant onboarding and delivery."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {isActive && (
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="city-deactivate-reason">Reason *</Label>
              <Textarea
                id="city-deactivate-reason"
                value={deactivateReason}
                onChange={(e) => setDeactivateReason(e.target.value)}
                placeholder="e.g. Suspending operations in this city temporarily"
                className="min-h-16 text-sm"
              />
            </div>
          )}
          <AlertDialogFooter>
            <Button type="button" variant="outline" className="rounded-full" onClick={() => setStatusOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={isActive ? "destructive" : "default"}
              className="rounded-full gap-1.5"
              disabled={pending || (isActive && !deactivateReason.trim())}
              onClick={toggleStatus}
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {pending ? "Saving…" : isActive ? "Deactivate" : "Activate"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit */}
      <AlertDialog open={editOpen} onOpenChange={(o) => { setEditOpen(o); if (!o) setFormError(null) }}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <div className="icon-badge icon-badge-primary h-11 w-11">
              <Pencil className="h-5 w-5" />
            </div>
            <AlertDialogTitle>Edit {city.name}</AlertDialogTitle>
            <AlertDialogDescription>Update this city&apos;s name or map centre.</AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-3">
            {outdated && (
              <div role="alert" className="space-y-2 rounded-xl border border-border bg-muted/40 p-3 text-sm">
                <p>This city was changed by someone else while you were editing. Load the latest values before saving.</p>
                <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={seedEditForm}>
                  Load latest values
                </Button>
              </div>
            )}
            {formError && <p className="text-sm text-destructive">{formError}</p>}

            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="city-name">Name *</Label>
              <Input id="city-name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl text-sm" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="city-lat">Latitude</Label>
                <Input id="city-lat" value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="Optional" className="rounded-xl text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="city-lng">Longitude</Label>
                <Input id="city-lng" value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="Optional" className="rounded-xl text-sm" />
              </div>
            </div>
          </div>

          <AlertDialogFooter>
            <Button type="button" variant="outline" className="rounded-full" onClick={() => setEditOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="button" className="rounded-full gap-1.5" disabled={pending || outdated} onClick={saveEdit}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
