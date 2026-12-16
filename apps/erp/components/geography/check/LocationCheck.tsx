"use client"

import { useEffect, useRef, useState } from "react"
import { Loader2, MapPin } from "lucide-react"
import type { GeographyCheckResult } from "@repo/types/admin-app"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { DynamicAreaMap } from "@/components/geography/markets/DynamicAreaMap"
import type { ContextArea } from "@/components/geography/markets/AreaMap"
import { AreaApiError } from "@/components/geography/markets/api"
import { CheckResultPanel } from "./CheckResultPanel"
import { parseCheckInput, type CheckInput } from "./check"

/*
 * "Check a location" (geography slice 8): click the map or type a point, and
 * the Go backend says what is placed there and what is allowed. The answer is
 * the server's; this component only asks and shows. A point outside the
 * admin's scope reads exactly like a point no area covers.
 */

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; result: GeographyCheckResult }
  | { kind: "failed"; message: string }

export function LocationCheck({ context, initial }: {
  context : ContextArea[]
  /** A point to check on arrival (the outlet page's "Open on the map", slice 9). */
  initial?: { latitude: string; longitude: string }
}) {
  const [input, setInput] = useState<CheckInput>({ latitude: "", longitude: "", atUtc: "" })
  const [errors, setErrors] = useState<Partial<Record<keyof CheckInput, string>>>({})
  const [state, setState] = useState<State>({ kind: "idle" })
  const [marker, setMarker] = useState<{ latitude: number; longitude: number } | null>(null)
  const seq = useRef(0)

  async function run(next: CheckInput) {
    const parsed = parseCheckInput(next)
    if (!parsed.ok) {
      setErrors(parsed.errors)
      return
    }
    setErrors({})
    const p = new URLSearchParams(parsed.query)
    setMarker({ latitude: Number(p.get("latitude")), longitude: Number(p.get("longitude")) })
    const mine = ++seq.current
    setState({ kind: "loading" })
    try {
      const res = await fetch(`/api/geography/check?${parsed.query}`, { cache: "no-store" })
      const body = await res.json().catch(() => ({}))
      if (mine !== seq.current) return // a later check superseded this one
      if (!res.ok) throw new AreaApiError(res.status, body?.code, messageFor(res.status, body))
      setState({ kind: "done", result: (body?.data ?? body) as GeographyCheckResult })
    } catch (err) {
      if (mine !== seq.current) return
      setState({ kind: "failed", message: err instanceof AreaApiError ? err.message : "The check could not be completed. Try again in a moment." })
    }
  }

  const ranInitial = useRef(false)
  useEffect(() => {
    if (!initial || ranInitial.current) return
    ranInitial.current = true
    const next = { ...input, latitude: initial.latitude, longitude: initial.longitude }
    setInput(next)
    void run(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function pick(p: { latitude: number; longitude: number }) {
    const next = { ...input, latitude: p.latitude.toFixed(6), longitude: p.longitude.toFixed(6) }
    setInput(next)
    void run(next)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-3">
        <DynamicAreaMap context={context} onPickPoint={pick} marker={marker} className="h-[520px]" />
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => { e.preventDefault(); void run(input) }}
          noValidate
        >
          <Field id="check-lat" label="Latitude" value={input.latitude} error={errors.latitude}
            onChange={(v) => setInput({ ...input, latitude: v })} placeholder="-1.2864" />
          <Field id="check-lng" label="Longitude" value={input.longitude} error={errors.longitude}
            onChange={(v) => setInput({ ...input, longitude: v })} placeholder="36.8172" />
          <div className="flex flex-col gap-1">
            <Label htmlFor="check-at">At (UTC, optional)</Label>
            <Input id="check-at" type="datetime-local" value={input.atUtc} className="w-52"
              onChange={(e) => setInput({ ...input, atUtc: e.target.value })} aria-invalid={Boolean(errors.atUtc)} />
            {errors.atUtc && <p className="text-xs text-destructive">{errors.atUtc}</p>}
          </div>
          <Button type="submit" disabled={state.kind === "loading"}>
            {state.kind === "loading" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MapPin className="mr-2 h-4 w-4" />}
            Check
          </Button>
        </form>
        <p className="text-xs text-muted-foreground">
          Click anywhere on the map, or type a point. Only restrictions are judged at the chosen time; areas, zones and
          country settings are as they are now.
        </p>
      </div>

      <div aria-live="polite">
        {state.kind === "idle" && (
          <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">Pick a point to see what applies there.</p>
        )}
        {state.kind === "loading" && (
          <div className="flex items-center gap-2 rounded-lg border p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />Checking…
          </div>
        )}
        {state.kind === "failed" && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm">{state.message}</p>
        )}
        {state.kind === "done" && <CheckResultPanel result={state.result} />}
      </div>
    </div>
  )
}

function messageFor(status: number, body: { message?: string; errors?: { message: string; field?: string }[] }): string {
  if (status === 400 && Array.isArray(body?.errors) && body.errors.length > 0) {
    return body.errors.map((e) => (e.field ? `${e.field}: ${e.message}` : e.message)).join("; ")
  }
  if (status === 404) return "Location checks are not available for your account's scope."
  if (status === 403) return "You do not have permission to check locations."
  return "The check could not be completed. Try again in a moment."
}

function Field(props: { id: string; label: string; value: string; error?: string; placeholder: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Input id={props.id} inputMode="decimal" value={props.value} placeholder={props.placeholder} className="w-36"
        onChange={(e) => props.onChange(e.target.value)} aria-invalid={Boolean(props.error)} />
      {props.error && <p className="text-xs text-destructive">{props.error}</p>}
    </div>
  )
}
