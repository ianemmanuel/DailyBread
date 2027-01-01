"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { AlertCircle, Check, Loader2 } from "lucide-react"
import type { CityViewport, CustomerAddress } from "@repo/types/customer-app"

import { AddressFields } from "@/components/location/AddressFields"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { ClientApiError, clientFetch } from "@/lib/api/client"
import { customerErrorMessage } from "@/lib/api/error-copy"
import { addressBody, addressFormSchema, type AddressFormValues } from "@/lib/validation/address"

/*
 * Changing a saved address: what is written on it, and where its pin is.
 *
 * The whole address is sent, with the version it was opened at. If it was changed
 * somewhere else meanwhile the backend refuses, and the latest is loaded under what
 * was typed here: fields the customer did not touch show the other change, and the
 * ones they did stay theirs to look at and save again. Nothing is overwritten unseen.
 *
 * Whether the pin is somewhere we deliver is the backend's answer, and only asked
 * when it moved.
 */

const DeliveryMap = dynamic(() => import("@/components/location/DeliveryMap"), {
  ssr    : false,
  loading: () => <div className="shimmer h-full min-h-[18rem] w-full rounded-2xl" />,
})

interface Point { latitude: number; longitude: number }

const valuesOf = (a: CustomerAddress): AddressFormValues => ({
  label               : a.label ?? "",
  addressLine1        : a.addressLine1,
  addressLine2        : a.addressLine2 ?? "",
  city                : a.city,
  postalCode          : a.postalCode ?? "",
  deliveryInstructions: a.deliveryInstructions ?? "",
})

export function EditAddressForm({ address, viewport }: { address: CustomerAddress; viewport: CityViewport }) {
  const router = useRouter()
  const [result, setResult] = React.useState<{ ok: boolean; message: string } | null>(null)
  /* The page's copy, or the answer to the last save until the page catches up. */
  const [current, setCurrent] = React.useState(address)
  /* Where they moved the pin to; null while it is where it was. */
  const [moved, setMoved] = React.useState<Point | null>(null)
  const pin = React.useMemo<Point>(
    () => moved ?? { latitude: current.latitude, longitude: current.longitude },
    [moved, current.latitude, current.longitude],
  )

  const form = useForm<AddressFormValues>({
    resolver     : zodResolver(addressFormSchema),
    mode         : "onTouched",
    defaultValues: valuesOf(address),
  })
  /* Read during render: react-hook-form only tracks what is subscribed to. */
  const { isDirty, isSubmitting } = form.formState

  const { reset } = form
  React.useEffect(() => {
    setCurrent(address)
    reset(valuesOf(address), { keepDirtyValues: true, keepErrors: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new version is a new address
  }, [address.updatedAt, reset])

  async function onSubmit(values: AddressFormValues) {
    setResult(null)
    try {
      const saved = await clientFetch<CustomerAddress>(`/api/account/addresses/${encodeURIComponent(address.id)}`, {
        method: "PUT",
        body  : JSON.stringify({ ...addressBody(values, pin), expectedUpdatedAt: current.updatedAt }),
      })
      setCurrent(saved)
      setMoved(null)
      reset(valuesOf(saved))
      setResult({ ok: true, message: "Address saved." })
      router.refresh()
    } catch (err) {
      setResult({ ok: false, message: customerErrorMessage(err, "We couldn't save that address.") })
      if (err instanceof ClientApiError && err.code === "ADDRESS_CHANGED") router.refresh()
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:items-start">
      <div className="space-y-2">
        <div className="h-[20rem] sm:h-[26rem]">
          <DeliveryMap
            viewport={viewport}
            point={pin}
            onPick={(latitude, longitude) => { setMoved({ latitude, longitude }); setResult(null) }}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {moved
            ? "The pin has moved. We check the new spot when you save."
            : "Drag the pin, or tap the map, to move this address."}
          {moved && (
            <Button type="button" variant="link" size="sm" className="h-auto px-1.5 text-primary-text" onClick={() => setMoved(null)}>
              Put it back
            </Button>
          )}
        </p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="surface space-y-5 p-5 sm:p-6" noValidate>
          <AddressFields control={form.control} />

          {result && (
            <p role={result.ok ? "status" : "alert"} className="flex items-start gap-2 text-sm text-muted-foreground">
              {result.ok
                ? <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                : <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />}
              {result.message}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={isSubmitting || (!isDirty && !moved)} className="h-11 rounded-full px-6">
              {isSubmitting && <Loader2 aria-hidden className="size-4 animate-spin" />}
              {isSubmitting ? "Saving…" : "Save changes"}
            </Button>
            <Button asChild variant="ghost" className="h-11 rounded-full px-5">
              <Link href="/account/addresses">Back to addresses</Link>
            </Button>
          </div>
        </form>
      </Form>
    </div>
  )
}
