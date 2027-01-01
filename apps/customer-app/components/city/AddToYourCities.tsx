"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { customerErrorMessage } from "@/lib/api/error-copy"
import { addCity } from "@/lib/market/actions"

/*
 * The one way a city being LOOKED at becomes one of the customer's: they press this.
 * Shown to a signed-in customer who has not chosen the city (the page decides).
 */
export function AddToYourCities({ citySlug, cityName }: { citySlug: string; cityName: string }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function add() {
    setBusy(true)
    setError(null)
    try {
      await addCity(citySlug)
      router.refresh()
    } catch (err) {
      setError(customerErrorMessage(err, `We couldn't add ${cityName} to your cities.`))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button type="button" variant="ghost" size="lg" disabled={busy} onClick={add} className="h-12 rounded-full px-6 text-base">
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Plus aria-hidden className="size-4" />}
        Add to your cities
      </Button>
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </>
  )
}
