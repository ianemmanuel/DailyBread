"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "@tanstack/react-form"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import {
  Loader2,
  MapPin,
  Phone,
  Mail,
  Store,
  Truck,
  BadgeDollarSign,
} from "lucide-react"
import { SearchableCombobox } from "@/components/onboarding/SearchableCombobox"
import dynamic from "next/dynamic"
import type { AddressSuggestion } from "@/components/outlets/OutletLocationPicker"

/*
 * The map is the point of this form, so it renders straight away — but
 * mapbox-gl is ~1.8 MB, and loading it as a separate chunk lets the rest of
 * the form paint and accept typing while it arrives, instead of everything
 * waiting on it.
 */
const OutletLocationPicker = dynamic(
  () => import("@/components/outlets/OutletLocationPicker").then((m) => m.OutletLocationPicker),
  {
    ssr    : false,
    loading: () => (
      <div className="h-[420px] w-full animate-pulse rounded-2xl bg-[var(--muted)]/30" />
    ),
  },
)
import { outletApplicationSchema } from "@/lib/validations/outlet-application"
import type { City } from "@/types/outlet"
import type { MerchantPlacement, OperatingFormatOption, OutletApplicationDetail, OutletApplicationFields } from "@repo/types/merchant-app"
import { majorToMinor, minorToMajor, type MenuCurrency } from "@/lib/menu/money"
import { ClientApiError, clientFetch } from "@/lib/api/client"

interface Props {
  cities : City[]
  formats: OperatingFormatOption[]
  /** The country's currency, read on the server: its scale turns typed amounts into minor units. */
  currency: MenuCurrency
  /** The application being edited; absent when starting one. */
  application?: OutletApplicationDetail
}

const inputCls =
  "bg-[var(--background)] border-[var(--border)] text-[var(--foreground)] " +
  "placeholder:text-[var(--muted-foreground)] focus-visible:ring-[var(--primary)]"

/*
  Section card.
  Uses var(--border) which resolves to:
    light → oklch(0.86 0.006 240)  — a soft grey line
    dark  → oklch(1 0 0 / 8%)      — a faint white line
  This gives the card-from-background separation in dark theme you asked for.
*/
function Section({
  icon: Icon, title, description, children,
}: {
  icon: React.ElementType
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <Card className="dash-card" style={{ borderColor: "var(--border)" }}>
      <CardHeader className="pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10">
            <Icon className="size-4 text-[var(--primary)]" />
          </div>
          <div>
            <CardTitle className="text-base font-semibold">{title}</CardTitle>
            <CardDescription className="text-xs">{description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  )
}

/* Shown only once the field has been touched — avoids noise on first load */
function InlineError({ errors, touched }: { errors: unknown[]; touched: boolean }) {
  if (!touched || errors.length === 0) return null
  return (
    <p className="mt-1 text-xs text-[var(--destructive)]">{String(errors[0])}</p>
  )
}

/*
 * The details of an outlet application. Saving never submits: documents come
 * next, on the application's own page, and the merchant submits from there.
 */
export function OutletApplicationForm({ cities, formats, currency, application }: Props) {
  const router = useRouter()

  /*
   * Geography's verdict for the current pin (Go backend), kept here so the
   * submit button can refuse a location the save would refuse anyway.
   * Presentation only — the Go backend asks the same question on submission and approval.
   */
  const [placement, setPlacement] = useState<MerchantPlacement | null>(null)
  const outsideCoverage = placement != null && !placement.allowed

  /*
   * Address fields filled from the map. A search result is a deliberate choice
   * by the merchant, so it replaces what is there; a dragged pin only fills gaps,
   * because nudging the marker should not quietly rewrite an address they typed
   * by hand.
   */
  function applyAddressSuggestion(parts: AddressSuggestion, replace: boolean) {
    for (const key of ["addressLine1", "neighborhood", "postalCode"] as const) {
      const suggested = parts[key]
      if (!suggested) continue
      if (replace || !form.getFieldValue(key)) form.setFieldValue(key, suggested)
    }
  }

  /*
    No <FormValues> type argument.
    TanStack Form v1 infers all types from defaultValues.
    Passing an explicit type causes "Expected 12 type arguments" TS error.
  */
  const form = useForm({
    defaultValues: {
      name         : application?.name ?? "",
      operatingFormatId: application?.operatingFormatId ?? "",
      cityId       : application?.cityId ?? "",
      phone        : application?.phone ?? "",
      email        : application?.email ?? "",
      bio          : application?.bio ?? "",
      addressLine1 : application?.addressLine1 ?? "",
      addressLine2 : application?.addressLine2 ?? "",
      neighborhood : application?.neighborhood ?? "",
      postalCode   : application?.postalCode ?? "",
      // empty → input renders blank; validator catches it
      latitude     : application?.latitude ?? ("" as unknown as number),
      longitude    : application?.longitude ?? ("" as unknown as number),
      deliveryRadius: application?.deliveryRadius ?? undefined,
      deliveryFee  : minorToMajor(application?.deliveryFeeMinor ?? undefined, currency) as number | undefined,
      minimumOrder : minorToMajor(application?.minimumOrderMinor ?? undefined, currency) as number | undefined,
    },
    onSubmit: async ({ value }) => {
      const parsed = outletApplicationSchema.safeParse(value)
      if (!parsed.success) {
        toast.error("Check the highlighted details", { description: parsed.error.issues[0]?.message })
        return
      }

      // Belt and braces with the disabled button — the submission refuses
      // this too, but a refusal the merchant was already warned about is a worse
      // experience than never sending the request.
      if (outsideCoverage) {
        toast.error("Outlets can't be registered at that location", {
          description: "Move your pin to an area open for new outlets and try again.",
        })
        return
      }

      /*
       * Money leaves in MINOR UNITS. The two money fields are typed in major
       * units because that is what a human types, and converted here because
       * this is the only place the currency's scale is known — 0 digits for
       * UGX, 2 for KES, 3 for KWD. Sending "150" straight into a minor-units
       * column would price a delivery at one and a half shillings.
       */
      const { deliveryFee, minimumOrder, ...rest } = parsed.data
      // Everything is sent: an emptied field is cleared, not left as it was.
      const payload: OutletApplicationFields = {
        ...rest,
        phone            : rest.phone ?? "",
        email            : rest.email ?? "",
        bio              : rest.bio ?? "",
        addressLine2     : rest.addressLine2 ?? "",
        neighborhood     : rest.neighborhood ?? "",
        postalCode       : rest.postalCode ?? "",
        deliveryRadius   : rest.deliveryRadius ?? null,
        deliveryFeeMinor : majorToMinor(deliveryFee, currency) ?? null,
        minimumOrderMinor: majorToMinor(minimumOrder, currency) ?? null,
      }

      try {
        const saved = await clientFetch<OutletApplicationDetail>(
          application ? `/api/outlets/applications/${application.id}` : "/api/outlets/applications",
          { method: application ? "PATCH" : "POST", body: JSON.stringify(payload) },
        )
        toast.success("Details saved")
        router.push(`/outlets/applications/${saved.id}`)
        if (application) router.refresh()
      } catch (err) {
        const known = err instanceof ClientApiError ? err : null
        toast.error(known?.message ?? "Couldn't save your outlet's details", {
          description: known?.errors?.map((e) => e.message).join(" ") || undefined,
          duration   : 6000,
        })
      }
    },
  })

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); form.handleSubmit() }}
      className="space-y-6"
      noValidate
    >
      {/* ── 1. Outlet Details ──────────────────────── */}
      <Section icon={Store} title="Outlet Details" description="Basic info customers will see">
        <div className="grid gap-4 sm:grid-cols-2">

          <form.Field
            name="name"
            validators={{
              onChange: ({ value }) => {
                const r = outletApplicationSchema.shape.name.safeParse(value)
                return r.success ? undefined : r.error.issues[0].message
              },
            }}
          >
            {(field) => (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="name">
                  Outlet Name <span className="text-[var(--destructive)]">*</span>
                </Label>
                <Input
                  id="name"
                  className={inputCls}
                  placeholder="e.g. Manu's Kitchen – Westlands"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                />
                <InlineError errors={field.state.meta.errors} touched={field.state.meta.isTouched} />
              </div>
            )}
          </form.Field>

          <form.Field
            name="operatingFormatId"
            validators={{ onChange: ({ value }) => (value ? undefined : "Please choose how this outlet operates") }}
          >
            {(field) => (
              <div className="space-y-1.5 sm:col-span-2">
                <Label>
                  How it operates <span className="text-[var(--destructive)]">*</span>
                </Label>
                <SearchableCombobox
                  aria-label="How it operates"
                  options={formats.map((f) => ({ value: f.id, label: f.name, description: f.description ?? undefined }))}
                  value={field.state.value || undefined}
                  onChange={field.handleChange}
                  placeholder={formats.length ? "Select one…" : "None available in your country yet"}
                  searchPlaceholder="Search…"
                  emptyText="No match."
                  disabled={formats.length === 0}
                />
                <InlineError errors={field.state.meta.errors} touched={field.state.meta.isTouched} />
              </div>
            )}
          </form.Field>

          <form.Field name="phone">
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="phone">
                  <Phone className="mr-1 inline size-3.5" />Phone
                </Label>
                <Input
                  id="phone"
                  className={inputCls}
                  placeholder="+254 700 000 000"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
              </div>
            )}
          </form.Field>

          <form.Field
            name="email"
            validators={{
              onBlur: ({ value }) => {
                if (!value) return undefined
                const r = outletApplicationSchema.shape.email.safeParse(value)
                return r.success ? undefined : "Invalid email address"
              },
            }}
          >
            {(field) => (
              <div className="space-y-1.5">
                <Label htmlFor="email">
                  <Mail className="mr-1 inline size-3.5" />Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  className={inputCls}
                  placeholder="outlet@example.com"
                  value={field.state.value}
                  onChange={(e) => field.handleChange(e.target.value)}
                  onBlur={field.handleBlur}
                />
                <InlineError errors={field.state.meta.errors} touched={field.state.meta.isTouched} />
              </div>
            )}
          </form.Field>
        </div>

        <form.Field
          name="bio"
          validators={{
            onChange: ({ value }) =>
              value && value.length > 300 ? "Max 300 characters" : undefined,
          }}
        >
          {(field) => (
            <div className="space-y-1.5">
              <Label htmlFor="bio">Short Description</Label>
              <Textarea
                id="bio"
                className={`${inputCls} resize-none`}
                rows={3}
                placeholder="Tell customers what makes this location special…"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
              />
              <div className="flex items-start justify-between">
                <InlineError errors={field.state.meta.errors} touched={field.state.meta.isTouched} />
                <span className="ml-auto text-[11px] text-[var(--muted-foreground)]">
                  {field.state.value?.length ?? 0}/300
                </span>
              </div>
            </div>
          )}
        </form.Field>
      </Section>

      {/* ── 2. Address ─────────────────────────────── */}
      <Section
        icon={MapPin}
        title="Location"
        description="Where this outlet operates — and what we can do there"
      >
        {/* City drives everything below it: the map, the coverage overlay and
            the verdict. So it leads the section rather than sitting up with
            the outlet's name. */}
        <form.Field
          name="cityId"
          validators={{
            onChange: ({ value }) => (value ? undefined : "Please select a city"),
          }}
        >
          {(field) => (
            <div className="space-y-1.5">
              <Label htmlFor="cityId">
                City <span className="text-[var(--destructive)]">*</span>
              </Label>
              <SearchableCombobox
                aria-label="City"
                options={cities.map((c) => ({ value: c.id, label: c.name }))}
                value={field.state.value || undefined}
                onChange={(v) => {
                  field.handleChange(v)
                  // A pin from the previous city is meaningless here — clear it
                  // rather than silently carrying coordinates across cities.
                  form.setFieldValue("latitude", "" as unknown as number)
                  form.setFieldValue("longitude", "" as unknown as number)
                  setPlacement(null)
                }}
                placeholder={cities.length ? "Select city…" : "No active cities available"}
                searchPlaceholder="Search cities…"
                emptyText="No matching city."
                disabled={cities.length === 0}
              />
              <p className="text-xs text-[var(--muted-foreground)]">
                Cities where DailyBread currently operates in your country.
              </p>
              <InlineError errors={field.state.meta.errors} touched={field.state.meta.isTouched} />
            </div>
          )}
        </form.Field>

        <form.Subscribe selector={(s) => [s.values.cityId, s.values.latitude, s.values.longitude] as const}>
          {([cityId, lat, lng]) => (
            <OutletLocationPicker
              cityId={cityId as string}
              cityName={cities.find((c) => c.id === cityId)?.name}
              latitude={typeof lat === "number" && !isNaN(lat) ? lat : null}
              longitude={typeof lng === "number" && !isNaN(lng) ? lng : null}
              onPick={(latitude, longitude) => {
                form.setFieldValue("latitude", latitude)
                form.setFieldValue("longitude", longitude)
              }}
              onAddressSuggested={applyAddressSuggestion}
              onPlacementChange={setPlacement}
            />
          )}
        </form.Subscribe>

        <form.Field
          name="addressLine1"
          validators={{
            onChange: ({ value }) => {
              const r = outletApplicationSchema.shape.addressLine1.safeParse(value)
              return r.success ? undefined : r.error.issues[0].message
            },
          }}
        >
          {(field) => (
            <div className="space-y-1.5">
              <Label htmlFor="addressLine1">
                Street Address <span className="text-[var(--destructive)]">*</span>
              </Label>
              <Input
                id="addressLine1"
                className={inputCls}
                placeholder="123 Moi Avenue"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
              />
              <InlineError errors={field.state.meta.errors} touched={field.state.meta.isTouched} />
            </div>
          )}
        </form.Field>

        <div className="grid gap-4 sm:grid-cols-3">
          {(["addressLine2", "neighborhood", "postalCode"] as const).map((name) => (
            <form.Field key={name} name={name}>
              {(field) => (
                <div className="space-y-1.5">
                  <Label htmlFor={name}>
                    {{ addressLine2: "Unit / Building", neighborhood: "Neighborhood", postalCode: "Postal Code" }[name]}
                  </Label>
                  <Input
                    id={name}
                    className={inputCls}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                </div>
              )}
            </form.Field>
          ))}
        </div>

        {/* Manual coordinates stay available as an escape hatch — the map is
            unavailable without a Mapbox token, and a merchant who already knows
            their exact coordinates should not be forced through it. The picker
            renders these same values, so typing here moves the pin. */}
        <details className="rounded-xl border border-[var(--border)] px-3.5 py-2.5">
          <summary className="cursor-pointer list-none text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]">
            Enter coordinates manually
          </summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {(["latitude", "longitude"] as const).map((name) => (
              <form.Field
                key={name}
                name={name}
                validators={{
                  onChange: ({ value }) => {
                    const raw = value as unknown as string | number
                    if (raw === "" || raw === undefined || raw === null)
                      return `${name === "latitude" ? "Latitude" : "Longitude"} is required`
                    if (isNaN(value as number)) return "Enter a valid number"
                    if (name === "latitude"  && ((value as number) < -90  || (value as number) > 90))  return "Must be between -90 and 90"
                    if (name === "longitude" && ((value as number) < -180 || (value as number) > 180)) return "Must be between -180 and 180"
                    return undefined
                  },
                }}
              >
                {(field) => (
                  <div className="space-y-1.5">
                    <Label htmlFor={name}>
                      {name === "latitude" ? "Latitude" : "Longitude"}{" "}
                      <span className="text-[var(--destructive)]">*</span>
                    </Label>
                    <Input
                      id={name}
                      type="number"
                      step="any"
                      className={inputCls}
                      placeholder={name === "latitude" ? "-1.2921" : "36.8219"}
                      value={
                        (field.state.value as unknown as string) === "" ||
                        isNaN(field.state.value as number)
                          ? ""
                          : (field.state.value as number)
                      }
                      onChange={(e) =>
                        field.handleChange(
                          e.target.value === ""
                            ? ("" as unknown as number)
                            : parseFloat(e.target.value)
                        )
                      }
                      onBlur={field.handleBlur}
                    />
                    <InlineError errors={field.state.meta.errors} touched={field.state.meta.isTouched} />
                  </div>
                )}
              </form.Field>
            ))}
          </div>
        </details>

      </Section>

      {/* ── 3. Delivery & Pricing ──────────────────── */}
      <Section icon={Truck} title="Delivery & Pricing" description="Optional — can be updated anytime">
        <div className="grid gap-4 sm:grid-cols-3">
          {(
            [
              { name: "deliveryRadius", label: "Delivery Radius (km)", placeholder: "5",   step: "0.5" },
              { name: "deliveryFee",    label: `Delivery fee (${currency.symbol})`.trim(),   placeholder: "150", step: "1" },
              { name: "minimumOrder",   label: `Minimum order (${currency.symbol})`.trim(), placeholder: "500", step: "1" },
            ] as const
          ).map(({ name, label, placeholder, step }) => (
            <form.Field
              key={name}
              name={name}
              validators={{
                onChange: ({ value }) => {
                  if (value !== undefined && (value as number) < 0) return "Must be 0 or more"
                  return undefined
                },
              }}
            >
              {(field) => (
                <div className="space-y-1.5">
                  <Label htmlFor={name}>
                    {name === "deliveryFee" && <BadgeDollarSign className="mr-1 inline size-3.5" />}
                    {label}
                  </Label>
                  <Input
                    id={name}
                    type="number"
                    min={0}
                    step={step}
                    className={inputCls}
                    placeholder={placeholder}
                    value={field.state.value ?? ""}
                    onChange={(e) =>
                      field.handleChange(
                        e.target.value === "" ? undefined : parseFloat(e.target.value)
                      )
                    }
                  />
                  <InlineError errors={field.state.meta.errors} touched={field.state.meta.isTouched} />
                </div>
              )}
            </form.Field>
          ))}
        </div>
      </Section>

      {/* ── Submit ─────────────────────────────────── */}
      <form.Subscribe selector={(s) => s.isSubmitting}>
        {(isSubmitting) => (
          <Button
            type="submit"
            disabled={isSubmitting || outsideCoverage}
            className="w-full rounded-xl"
          >
            {isSubmitting ? (
              <><Loader2 className="size-4 animate-spin" />Saving…</>
            ) : (
              <>Save and continue</>
            )}
          </Button>
        )}
      </form.Subscribe>

      <p className="-mt-3 text-center text-xs text-[var(--muted-foreground)]">
        Next, you&apos;ll upload any documents this outlet needs and submit it for review.
      </p>

      {outsideCoverage && (
        <p className="-mt-3 text-center text-xs text-[var(--destructive)]">
          Move your pin to an area open for new outlets to continue — we can&apos;t register an outlet at
          this location.
        </p>
      )}
    </form>
  )
}
