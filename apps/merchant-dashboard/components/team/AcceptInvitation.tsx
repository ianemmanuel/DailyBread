"use client"

import * as React from "react"
import { Loader2, MailCheck, MailWarning } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ClientApiError, clientFetch } from "@/lib/api/client"
import { ROLE_LABEL } from "./TeamPanel"
import type { MerchantRole } from "@/lib/queries/team"

interface Offer {
  merchantName: string
  email       : string
  role        : MerchantRole
  outletScope : "ALL" | "RESTRICTED"
  expiresAt   : string
  status      : "PENDING" | "ACCEPTED" | "REVOKED" | "EXPIRED"
}

const UNUSABLE: Record<string, string> = {
  ACCEPTED: "This invitation has already been used.",
  REVOKED : "This invitation was withdrawn.",
  EXPIRED : "This invitation has expired. Ask your admin to send a new one.",
}

// What the backend's refusals mean to the person who clicked.
const REFUSAL: Record<string, string> = {
  INVITATION_EMAIL_MISMATCH: "You are signed in with a different email address than the one invited. Sign in with the invited address.",
  EMAIL_NOT_VERIFIED       : "Verify your email address with your sign-in provider, then try again.",
  ALREADY_A_MEMBER         : "Your account already belongs to a merchant.",
  APPLICATION_IN_PROGRESS  : "You have a merchant application in progress. Finish or withdraw it first.",
  INVITATION_NO_LONGER_VALID: "This invitation has already been used or withdrawn, or its merchant can no longer add members.",
  INVITATION_EXPIRED       : "This invitation has expired. Ask your admin to send a new one.",
}

export function AcceptInvitation({ token }: { token: string }) {
  const [offer, setOffer] = React.useState<Offer | null>(null)
  const [problem, setProblem] = React.useState<string | null>(token ? null : "This link has no invitation in it.")
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!token) return
    clientFetch<Offer>("/api/invitations/preview", { method: "POST", body: JSON.stringify({ token }) })
      .then(setOffer)
      .catch((err) => setProblem(err instanceof ClientApiError ? err.message : "We couldn't read this invitation."))
  }, [token])

  async function accept() {
    setBusy(true)
    try {
      await clientFetch("/api/invitations/accept", { method: "POST", body: JSON.stringify({ token }) })
      window.location.assign("/")
    } catch (err) {
      setProblem(err instanceof ClientApiError ? (REFUSAL[err.code] ?? err.message) : "Couldn't accept the invitation.")
      setBusy(false)
    }
  }

  const usable = offer?.status === "PENDING"

  return (
    <div className="w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-8 text-center">
      {problem ? <MailWarning className="mx-auto size-8 text-warning" /> : <MailCheck className="mx-auto size-8 text-primary" />}
      <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Join {offer?.merchantName ?? "a merchant"}</h1>

      {!offer && !problem && <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />}

      {offer && (
        <p className="text-sm text-muted-foreground">
          You&apos;ve been invited as <strong className="text-foreground">{ROLE_LABEL[offer.role]}</strong>
          {offer.outletScope === "RESTRICTED" ? " for selected locations" : ""}. This invitation is for{" "}
          <strong className="text-foreground">{offer.email}</strong>: sign in with that address to accept.
        </p>
      )}
      {offer && !usable && <p className="text-sm text-destructive">{UNUSABLE[offer.status] ?? "This invitation can't be used."}</p>}
      {problem && <p className="text-sm text-destructive">{problem}</p>}

      {usable && (
        <Button onClick={accept} disabled={busy} className="w-full">
          {busy && <Loader2 className="size-3.5 animate-spin" />} Accept invitation
        </Button>
      )}
    </div>
  )
}
