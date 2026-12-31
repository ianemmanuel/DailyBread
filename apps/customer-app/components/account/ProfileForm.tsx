"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { AlertCircle, Check, Loader2 } from "lucide-react"
import type { CustomerAccount } from "@repo/types/customer-app"

import { Button } from "@/components/ui/button"
import {
  Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { ClientApiError, clientFetch } from "@/lib/api/client"
import { customerErrorMessage } from "@/lib/api/error-copy"
import { profileFormSchema, type ProfileFormValues } from "@/lib/validation/profile"

/*
 * The customer's names and phone, which DailyBread keeps itself: Clerk's own menu
 * no longer offers a name to edit (app/layout.tsx), so there is one place for it.
 * The email, password and devices are Clerk's and stay there.
 *
 * Only what was changed is sent, with the version it was changed from, so a save
 * in another tab is never overwritten unseen.
 */

type Profile = Pick<CustomerAccount, "firstName" | "lastName" | "fullName" | "phone" | "updatedAt">

const FIELDS = ["firstName", "lastName", "phone"] as const

const valuesOf = (p: Profile): ProfileFormValues => ({
  firstName: p.firstName ?? "", lastName: p.lastName ?? "", phone: p.phone ?? "",
})

export function ProfileForm({ profile }: { profile: Profile }) {
  const router = useRouter()
  const [result, setResult] = React.useState<{ ok: boolean; message: string } | null>(null)
  /* What the form is measured against: the page's copy, or the answer to the last
   * save until the page catches up. */
  const [current, setCurrent] = React.useState(profile)

  const form = useForm<ProfileFormValues>({
    resolver     : zodResolver(profileFormSchema(current.phone)),
    mode         : "onTouched",
    defaultValues: valuesOf(profile),
  })
  /* Read during render: react-hook-form only tracks what is subscribed to. */
  const { dirtyFields, isDirty, isSubmitting } = form.formState

  /* The page was read again, here or after a save elsewhere: take its values, and
   * keep whatever is being typed. */
  const { reset } = form
  React.useEffect(() => {
    setCurrent(profile)
    reset(valuesOf(profile), { keepDirtyValues: true, keepErrors: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new version is a new profile
  }, [profile.updatedAt, reset])

  async function onSubmit(values: ProfileFormValues) {
    setResult(null)
    const changed = Object.fromEntries(
      FIELDS.filter((f) => dirtyFields[f]).map((f) => [f, values[f] || null]),
    )
    try {
      const saved = await clientFetch<CustomerAccount>("/api/account/profile", {
        method: "PATCH",
        body  : JSON.stringify({ ...changed, expectedUpdatedAt: current.updatedAt }),
      })
      setCurrent(saved)
      reset(valuesOf(saved))
      setResult({ ok: true, message: "Your details are saved." })
      router.refresh()
    } catch (err) {
      const refused = err instanceof ClientApiError ? err : null
      let placed = false
      for (const { field, message } of refused?.errors ?? []) {
        const name = FIELDS.find((f) => f === field)
        if (!name) continue
        form.setError(name, { message: `This ${message}.` }, { shouldFocus: !placed })
        placed = true
      }
      if (placed) return
      setResult({ ok: false, message: customerErrorMessage(err, "We couldn't save your details.") })
      /* Someone saved first, or the account changed under them: show what is true now. */
      if (refused && (refused.status === 409 || refused.status === 403)) router.refresh()
    }
  }

  const unsplit = !current.firstName && !current.lastName ? current.fullName : null

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="surface space-y-5 p-6 sm:p-8" noValidate>
        {unsplit && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            We have your name as <span className="font-medium text-foreground">{unsplit}</span>.
            Tell us which part is your first name and which is your last.
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="firstName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>First name</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="given-name" className="h-11 text-base sm:text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="lastName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Last name</FormLabel>
                <FormControl>
                  <Input {...field} autoComplete="family-name" className="h-11 text-base sm:text-sm" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem className="sm:max-w-sm">
              <FormLabel>
                Phone number
                <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
              </FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+254 700 000 000"
                  className="h-11 text-base sm:text-sm"
                />
              </FormControl>
              <FormDescription>With the country code. We use it to reach you about your food.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={!isDirty || isSubmitting} className="h-11 rounded-full px-6">
            {isSubmitting && <Loader2 aria-hidden className="size-4 animate-spin" />}
            {isSubmitting ? "Saving…" : "Save changes"}
          </Button>
          <p role="status" className="flex items-start gap-2 text-sm text-muted-foreground">
            {result && (
              <>
                {result.ok
                  ? <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                  : <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />}
                {result.message}
              </>
            )}
          </p>
        </div>
      </form>
    </Form>
  )
}
