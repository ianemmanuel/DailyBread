import type { Metadata } from "next"
import Link from "next/link"
import { Check } from "lucide-react"

import { Button } from "@/components/ui/button"

/*
 * `/goodbye` — where closing an account ends. Public and static on purpose: whoever
 * arrives has no account and no session any more. Not under `/account`, all of which
 * needs one (proxy.ts).
 */

export const metadata: Metadata = {
  title : "Account closed",
  robots: { index: false, follow: false },
}

export default function GoodbyePage() {
  return (
    <div className="band-tight">
      <div className="surface mx-auto max-w-lg px-6 py-12 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary-subtle">
          <Check aria-hidden className="size-6 text-primary-subtle-fg" />
        </div>
        <h1 className="heading-md mt-5 text-foreground">Your account is closed</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
          Your details, addresses and cities have been erased. Thank you for eating with us.
          You can still browse what&apos;s near you, and you&apos;re welcome back any time.
        </p>
        <div className="mt-6 flex justify-center">
          <Button asChild variant="brand" className="h-11 rounded-full px-6">
            <Link href="/">Back to DailyBread</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
