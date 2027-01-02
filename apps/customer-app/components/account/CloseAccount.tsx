"use client"

import * as React from "react"
import Link from "next/link"
import { useClerk, useReverification } from "@clerk/nextjs"
import { isReverificationCancelledError } from "@clerk/nextjs/errors"
import { AlertCircle, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ClientApiError, clientFetch } from "@/lib/api/client"
import { customerErrorMessage } from "@/lib/api/error-copy"

/*
 * The last step of closing an account. The backend refuses unless the customer proved
 * who they are in the last ten minutes; what it answers then is turned into what
 * Clerk's `useReverification` reads, which asks them in Clerk's own dialog and sends
 * the request again.
 */

const CLOSED_PAGE = "/goodbye"

/** Long enough for signing out to finish; past it we leave anyway. */
const SIGN_OUT_MS = 5000

const PROVE_IT_IS_YOU = {
  clerk_error: {
    type    : "forbidden",
    reason  : "reverification-error",
    metadata: { reverification: { level: "first_factor", afterMinutes: 10 } },
  },
} as const

/** No answer, or a failure on the way: it may have been closed all the same. Only a
 *  refusal says that it was not. Asking again is safe, and settles it. */
const isUncertain = (err: unknown) => !(err instanceof ClientApiError) || err.status >= 500
const UNCERTAIN = "We couldn't confirm whether your account was closed. Press “Close my account” again: if it's closed already, that changes nothing."

async function close(): Promise<{ closed?: boolean } | typeof PROVE_IT_IS_YOU> {
  try {
    return await clientFetch<{ closed: boolean }>("/api/account/close", {
      method: "POST",
      body  : JSON.stringify({ acknowledged: true }),
    })
  } catch (err) {
    if (err instanceof ClientApiError && err.code === "REAUTHENTICATION_REQUIRED") return PROVE_IT_IS_YOU
    throw err
  }
}

export function CloseAccount() {
  const { signOut } = useClerk()
  const closeVerified = useReverification(close)
  const [understood, setUnderstood] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!understood || busy) return
    setBusy(true)
    setError(null)
    try {
      const answer = (await closeVerified()) as { closed?: boolean } | null
      if (!answer?.closed) {
        /* Asked, and the backend still could not tell that it is them. */
        setError("We couldn't confirm that it's you, so your account is still open. Please try again.")
        setBusy(false)
        return
      }
    } catch (err) {
      setError(
        isReverificationCancelledError(err)
          ? "Your account is still open. To close it, confirm that it's you."
          : err instanceof ClientApiError && err.status === 401
            ? "You're no longer signed in, so we can't tell whether your account was closed. Sign in again to check: if it was, you won't get back into it."
            : isUncertain(err)
              ? UNCERTAIN
              : customerErrorMessage(err, "We couldn't close your account. Please try again."),
      )
      setBusy(false)
      return
    }
    /* Closed. Their sign-in may be deleted already, so signing out can fail or never
     * answer: they leave this page whatever it does, with a full load, so nothing of
     * the account stays in memory. */
    await Promise.race([
      Promise.resolve(signOut({ redirectUrl: CLOSED_PAGE })).catch(() => undefined),
      new Promise((done) => setTimeout(done, SIGN_OUT_MS)),
    ])
    window.location.assign(CLOSED_PAGE)
  }

  return (
    <form onSubmit={submit} className="surface space-y-5 p-6 sm:p-8">
      <label className="flex items-start gap-3 text-sm leading-relaxed text-foreground">
        <input
          type="checkbox"
          checked={understood}
          disabled={busy}
          onChange={(e) => setUnderstood(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-destructive"
        />
        I understand that my account and everything in it will be erased, and that this can&apos;t be undone.
      </label>

      <p className="text-sm leading-relaxed text-muted-foreground">
        We may ask you to confirm that it&apos;s you before we close it.
      </p>

      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="destructive" disabled={!understood || busy} className="h-11 rounded-full px-6">
          {busy && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {busy ? "Closing…" : "Close my account"}
        </Button>
        {!busy && (
          <Button asChild variant="outline" className="h-11 rounded-full px-6">
            <Link href="/account">Keep my account</Link>
          </Button>
        )}
      </div>
    </form>
  )
}
