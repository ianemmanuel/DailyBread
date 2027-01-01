"use client"

import * as React from "react"
import type { Control } from "react-hook-form"

import {
  FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { AddressFormValues } from "@/lib/validation/address"

/** What a customer writes on an address: the same fields to save one and to change it. */
const FIELDS: {
  name        : "addressLine1" | "addressLine2" | "deliveryInstructions" | "city" | "label"
  label       : string
  optional?   : boolean
  placeholder : string
  autoComplete?: string
  hint?       : string
  long?       : boolean
  half?       : boolean
}[] = [
  { name: "addressLine1", label: "Street, building or landmark", placeholder: "Rhapta Road, Cove Court", autoComplete: "address-line1" },
  {
    name: "addressLine2", label: "Apartment, floor or unit", optional: true, placeholder: "Apartment 3B, fourth floor", autoComplete: "address-line2",
    hint: "The pin gets the rider to the building — this gets them to your door.",
  },
  {
    name: "deliveryInstructions", label: "Delivery instructions", optional: true, long: true,
    placeholder: "Green gate. Call from the gate and ask for John.",
  },
  { name: "city", label: "City", placeholder: "Nairobi", autoComplete: "address-level2", half: true },
  { name: "label", label: "Name it", optional: true, placeholder: "Home, Work, Mum's place", half: true },
]

export function AddressFields({ control }: { control: Control<AddressFormValues> }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {FIELDS.map((f) => (
        <FormField
          key={f.name}
          control={control}
          name={f.name}
          render={({ field }) => (
            <FormItem className={f.half ? undefined : "sm:col-span-2"}>
              <FormLabel>
                {f.label}
                {f.optional && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
              </FormLabel>
              <FormControl>
                {f.long
                  ? <Textarea {...field} placeholder={f.placeholder} rows={2} className="text-base sm:text-sm" />
                  : (
                    <Input
                      {...field}
                      placeholder={f.placeholder}
                      autoComplete={f.autoComplete}
                      className="h-11 text-base sm:text-sm"
                    />
                  )}
              </FormControl>
              {f.hint && <FormDescription>{f.hint}</FormDescription>}
              <FormMessage />
            </FormItem>
          )}
        />
      ))}
    </div>
  )
}
