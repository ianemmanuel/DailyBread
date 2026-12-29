"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { QuoteLineRequest } from "@repo/types/customer-app"

import type { QuoteAnswer } from "@/app/api/quote/route"
import { clientFetch } from "@/lib/api/client"
import { customerErrorMessage } from "@/lib/api/error-copy"
import { acceptQuote, NO_QUOTE, receiveQuote, type QuoteState } from "@/lib/meal/quote"

/** Long enough that ticking three boxes asks once. */
const SETTLE_MS = 400

export interface MealQuote extends QuoteState {
  deliverTo: string | null
  loading  : boolean
  error    : string | null
  ask      : () => void
  accept   : () => void
}

/**
 * The price of what is chosen, from the server. Asked again when the choice
 * changes and when the customer comes back to the tab; an answer to an older
 * question is dropped. `line` is null while something still has to be chosen.
 */
export function useMealQuote(input: {
  citySlug     : string
  outletId     : string
  fulfilAt     : string | null
  pageListMinor: number
  line         : QuoteLineRequest | null
}): MealQuote {
  const { citySlug, outletId, fulfilAt, pageListMinor } = input
  const [state, setState] = useState<QuoteState>(NO_QUOTE)
  const [deliverTo, setDeliverTo] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const asked = useRef(0)
  const agreedKey = useRef<string | null>(null)
  const line = input.line ? JSON.stringify(input.line) : null

  const ask = useCallback(async () => {
    const turn = ++asked.current
    if (!line) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      /* A time that has passed while the page was open is no longer a plan. */
      const later = fulfilAt && Date.parse(fulfilAt) > Date.now() ? { fulfilAt } : {}
      const answer = await clientFetch<QuoteAnswer>("/api/quote", {
        method: "POST",
        body  : JSON.stringify({
          citySlug, outletId, ...later, lines: [JSON.parse(line)],
          ...(agreedKey.current ? { reviewedKey: agreedKey.current } : {}),
        }),
      })
      if (turn !== asked.current) return
      setState((prev) => {
        const next = receiveQuote(prev, answer.quote, pageListMinor)
        agreedKey.current = next.agreed?.key ?? null
        return next
      })
      setDeliverTo(answer.deliverTo)
    } catch (err) {
      if (turn === asked.current) setError(customerErrorMessage(err, "We couldn't check the price just now."))
    } finally {
      if (turn === asked.current) setLoading(false)
    }
  }, [citySlug, outletId, fulfilAt, pageListMinor, line])

  useEffect(() => {
    const timer = setTimeout(ask, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [ask])

  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible") void ask() }
    document.addEventListener("visibilitychange", back)
    return () => document.removeEventListener("visibilitychange", back)
  }, [ask])

  const accept = useCallback(() => setState((prev) => {
    const next = acceptQuote(prev)
    agreedKey.current = next.agreed?.key ?? null
    return next
  }), [])

  return { ...state, deliverTo, loading, error, ask, accept }
}
