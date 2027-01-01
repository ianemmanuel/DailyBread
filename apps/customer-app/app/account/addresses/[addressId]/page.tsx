import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight } from "lucide-react"

import { AccountUnavailable } from "@/components/account/AccountStates"
import { EditAddressForm } from "@/components/account/EditAddressForm"
import { getAccount } from "@/lib/data/account"

/*
 * `/account/addresses/[addressId]` — change one saved address.
 *
 * Found in the caller's OWN book, so an id that is not theirs, or is gone, is simply
 * not found. The map opens on the address's own pin, which every one has, so it needs
 * no city: an address can be corrected after its city closed.
 */

export const metadata: Metadata = {
  title : "Edit address",
  robots: { index: false, follow: false },
}

export default async function EditAddressPage({ params }: { params: Promise<{ addressId: string }> }) {
  const [{ addressId }, state] = await Promise.all([params, getAccount()])
  if (state.kind !== "ok") return <AccountUnavailable state={state} />

  const address = state.session.addresses.find((a) => a.id === addressId)
  if (!address) notFound()

  return (
    <div className="band-tight space-y-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm text-muted-foreground">
        <Link href="/account" className="rounded-sm hover:text-foreground hover:underline">Account</Link>
        <ChevronRight aria-hidden className="size-3.5" />
        <Link href="/account/addresses" className="rounded-sm hover:text-foreground hover:underline">Delivery addresses</Link>
        <ChevronRight aria-hidden className="size-3.5" />
        <span className="text-foreground">Edit</span>
      </nav>

      <h1 className="heading-xl text-balance">Edit {address.label ?? address.addressLine1}</h1>

      <EditAddressForm
        address={address}
        viewport={{ center: { latitude: address.latitude, longitude: address.longitude }, bounds: null }}
      />
    </div>
  )
}
