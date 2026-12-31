"use client"

import { useState } from "react"
import Link from "next/link"
import { Loader2, UserSearch } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { send } from "@/lib/api/send"
import { customerName, lookupBody } from "@/lib/customers"
import type { CustomerLookupResult } from "@/types"
import { CustomerStatusBadge } from "./CustomerStatusBadge"

/**
 * Finds one customer by their exact email or phone, wherever they are: for the
 * person on the line, who may have no address in this admin's area. The backend
 * records every lookup, and says of each result whether this admin may open it.
 */
export function CustomerLookup() {
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)
  const [found, setFound] = useState<CustomerLookupResult["customers"] | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function find(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setFound(null)
    setError(null)
    const res = await send<CustomerLookupResult>("/api/customers/lookup", "POST", lookupBody(typed))
    setBusy(false)
    if (res.ok) setFound(res.data.customers)
    else setError(res.message)
  }

  return (
    <section className="admin-card space-y-3" aria-labelledby="customer-lookup-title">
      <div>
        <h2 id="customer-lookup-title" className="text-sm font-semibold text-foreground">Find one customer</h2>
        <p className="text-xs text-muted-foreground">
          By the whole email or phone number (with its country code), anywhere. Each lookup is recorded with your name.
        </p>
      </div>

      <form onSubmit={find} className="flex flex-wrap items-end gap-2">
        <div className="w-full space-y-1.5 sm:w-80">
          <Label htmlFor="customer-lookup" className="text-xs">Email or phone</Label>
          <Input id="customer-lookup" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </div>
        <Button type="submit" variant="outline" className="gap-1.5 rounded-full" disabled={busy || typed.trim() === ""}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserSearch className="h-4 w-4" />}
          Find
        </Button>
      </form>

      <div role="status">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {found?.length === 0 && <p className="text-sm text-muted-foreground">Nobody has exactly that email or phone.</p>}
        {found && found.length > 0 && (
          <ul className="divide-y divide-border/60">
            {found.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{customerName(c) ?? "No name given"}</p>
                  <p className="truncate text-xs text-muted-foreground">{[c.email, c.phone].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex items-center gap-3">
                  <CustomerStatusBadge status={c.status} />
                  {c.inReach
                    ? <Button asChild variant="ghost" size="sm" className="rounded-full"><Link href={`/customers/${c.id}`}>View</Link></Button>
                    : <span className="text-xs text-muted-foreground">Outside your area</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
