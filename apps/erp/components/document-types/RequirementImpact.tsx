"use client"

import { useState } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { moment } from "@/lib/documents/labels"
import { send, type Sent } from "@/lib/api/send"
import type { AcknowledgedImpact } from "@repo/types/admin-app"
import type { RequirementImpact } from "@/types/document-type.types"

type Method = "POST" | "PUT" | "PATCH"
/** The request body, with the reason typed and, once confirmed, the numbers shown. */
type Body   = (why: string, acknowledgedImpact?: AcknowledgedImpact) => unknown

const serious = (i: RequirementImpact) => i.loosensLaw || i.tightens

/**
 * Makes a change to what is asked for. The server is first asked what the very
 * same change would do; when that is serious it is shown, and the change waits
 * until whom it reaches is confirmed and justified. The server checks it all again.
 */
export function useImpact() {
  const [shown, setShown] = useState<{ of: string; impact: RequirementImpact } | null>(null)
  const [seen, setSeen]   = useState(false)
  const reset = () => { setShown(null); setSeen(false) }
  const keyOf = (url: string, method: Method, body: Body) => `${method} ${url} ${JSON.stringify(body(""))}`

  /** Asks and shows; null when nothing about it is serious. */
  async function preview(url: string, method: Method, body: Body, why = ""): Promise<Sent<RequirementImpact | null>> {
    reset()
    const res = await send<RequirementImpact>(`${url}?preview=true`, method, body(why))
    if (!res.ok || !serious(res.data)) return res.ok ? { ...res, data: null } : res
    setShown({ of: keyOf(url, method, body), impact: res.data })
    return res
  }

  /** null: not made yet, the impact is on screen for the admin to confirm. */
  async function make<T>(url: string, method: Method, body: Body, why: string): Promise<Sent<T> | null> {
    if (shown?.of !== keyOf(url, method, body)) {
      const asked = await preview(url, method, body, why)
      if (!asked.ok) return asked
      if (asked.data) return null
      return send<T>(url, method, body(why))
    }
    const { impact } = shown
    if (!seen) return { ok: false, message: "Confirm whom this reaches first." }
    if (why.length < impact.justificationLength) return { ok: false, message: `Justify this change in at least ${impact.justificationLength} characters.` }
    const res = await send<T>(url, method, body(why, { merchants: impact.merchants, outlets: impact.outlets }))
    if (!res.ok && res.code === "IMPACT_NOT_ACKNOWLEDGED") reset() // the numbers moved: they are asked for again
    return res
  }

  return { impact: shown?.impact ?? null, seen, setSeen, reset, preview, make }
}

const many = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`

export function ImpactNotice({ impact, seen, onSeen }: { impact: RequirementImpact; seen: boolean; onSeen: (v: boolean) => void }) {
  const tooSoon = new Date(impact.effectiveFrom) < new Date(impact.earliestEffectiveFrom)
  return (
    <div className="space-y-2 rounded-xl border border-destructive/30 bg-destructive-bg px-3.5 py-3 text-xs text-foreground">
      <p className="font-medium">
        {impact.loosensLaw ? "This takes away something the law requires."
          : impact.legalPolicy ? "This makes the law's requirement harder on merchants who trade today."
            : "This can stop merchants who trade today."}
      </p>
      <p>It reaches {many(impact.merchants, "merchant")} and {many(impact.outlets, "outlet")}.</p>
      <p>
        {tooSoon
          ? `It cannot take effect before ${moment(impact.earliestEffectiveFrom)}. Choose a later day, or leave the day empty.`
          : `It takes effect on ${moment(impact.effectiveFrom)}. Until then nothing changes.`}
      </p>
      <label className="flex items-center gap-2"><Checkbox checked={seen} onCheckedChange={(c) => onSeen(c === true)} />I have checked whom this reaches</label>
    </div>
  )
}
