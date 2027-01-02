import type { Metadata } from "next"

import { AccountUnavailable } from "@/components/account/AccountStates"
import { CloseAccount } from "@/components/account/CloseAccount"
import { getAccount } from "@/lib/data/account"

/*
 * `/account/close` — what closing an account means, said before it is asked for.
 *
 * A suspended customer cannot close their own account: they get the same panel as on
 * `/account`, which names who to write to.
 */

export const metadata: Metadata = {
  title : "Close your account",
  robots: { index: false, follow: false },
}

const CONSEQUENCES = [
  "It's permanent. We can't reopen the account or bring anything back, even if you ask us straight away.",
  "We erase your name, email, phone number, delivery addresses and cities.",
  "We delete your sign-in too, usually straight away. Another device may look signed in for a while, but nothing there can use your account.",
  "This browser forgets where you ordered. Another one may remember a delivery spot until you clear its cookies.",
  "You can sign up again with the same email, but you'd start from nothing.",
  "We keep a record that an account was closed and when, without your name or contact details.",
]

export default async function CloseAccountPage() {
  const state = await getAccount()
  if (state.kind !== "ok") return <AccountUnavailable state={state} />

  return (
    <div className="band-tight mx-auto w-full max-w-2xl space-y-8">
      <header className="space-y-2">
        <h1 className="heading-xl text-balance">Close your account</h1>
        <p className="lede break-words">{state.session.customer.email}</p>
      </header>

      <section aria-labelledby="close-means-title" className="space-y-4">
        <h2 id="close-means-title" className="heading-md">What happens when you close it</h2>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
          {CONSEQUENCES.map((c) => <li key={c}>{c}</li>)}
        </ul>
      </section>

      <CloseAccount />
    </div>
  )
}
