"use client"

import * as React from "react"
import { toast } from "sonner"
import { Loader2, Save, Store, Utensils } from "lucide-react"
import type { OutletProfile } from "@repo/types/merchant-app"
import { FormField, FormSection } from "@/components/dashboard/form"
import { ImageUploadField, type ImageValue } from "@/components/profile/ImageUploadField"
import { TagMultiSelect } from "@/components/profile/TagMultiSelect"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { ClientApiError } from "@/lib/api/client"
import { choicesFrom, optionsWith } from "@/lib/outlets/profile"
import { releasePreview } from "@/lib/profile/media"
import { useBusinessCategories, useMerchantFoodTags, useSaveOutletProfile } from "@/lib/queries/profile"
import { PROFILE_LIMITS } from "@/lib/validations/profile"

/*
 * What this outlet tells customers in place of the business profile. A blank
 * field says nothing of its own, so the business's shows; the placeholder is
 * that value. The server works out what customers see and screens the words.
 */
export function OutletProfileSection({ profile }: { profile: OutletProfile | null }) {
  if (!profile) {
    return (
      <p className="rounded-xl border border-dashed border-border px-5 py-4 text-sm text-muted-foreground">
        This location&apos;s public profile couldn&apos;t be loaded. Refresh the page to try again.
      </p>
    )
  }
  // A new version is a new form: what was typed is what was saved.
  return <OutletProfileForm key={profile.updatedAt ?? "none"} profile={profile} />
}

const TEXT = [
  { key: "displayName", label: "Public name", max: PROFILE_LIMITS.displayName, long: false },
  { key: "tagline",     label: "Tagline",     max: PROFILE_LIMITS.tagline,     long: false },
  { key: "description", label: "Description", max: PROFILE_LIMITS.description, long: true },
  { key: "publicEmail", label: "Public email", max: 254, long: false },
  { key: "publicPhone", label: "Public phone", max: 30,  long: false },
] as const
type TextKey = (typeof TEXT)[number]["key"]

function OutletProfileForm({ profile }: { profile: OutletProfile }) {
  const { overrides, inherited, effective, names, images } = profile
  const { data: foodTags } = useMerchantFoodTags()
  const { data: categories } = useBusinessCategories()
  const save = useSaveOutletProfile(profile.outletId)

  const [text, setText] = React.useState<Record<TextKey, string>>(() => ({
    displayName: overrides.displayName ?? "", tagline: overrides.tagline ?? "", description: overrides.description ?? "",
    publicEmail: overrides.publicEmail ?? "", publicPhone: overrides.publicPhone ?? "",
  }))
  const image = (key: string | null): ImageValue | null => (key ? { storageKey: key, url: images[key] ?? "", isLocal: false } : null)
  const [logo, setLogo]   = React.useState(() => image(overrides.logoStorageKey))
  const [cover, setCover] = React.useState(() => image(overrides.coverStorageKey))
  const [cuisineIds, setCuisineIds]   = React.useState(effective.cuisineIds)
  const [categoryIds, setCategoryIds] = React.useState(effective.businessCategoryIds)
  const [errors, setErrors] = React.useState<Record<string, string>>({})

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErrors({})
    try {
      await save.mutateAsync({
        displayName: text.displayName.trim() || null, tagline: text.tagline.trim() || null, description: text.description.trim() || null,
        publicEmail: text.publicEmail.trim() || null, publicPhone: text.publicPhone.trim() || null,
        logoStorageKey: logo?.storageKey ?? null, coverStorageKey: cover?.storageKey ?? null,
        cuisines          : choicesFrom(inherited.cuisineIds, cuisineIds),
        businessCategories: choicesFrom(inherited.businessCategoryIds, categoryIds),
        updatedAt: profile.updatedAt,
      })
      for (const v of [logo, cover]) if (v?.isLocal) releasePreview(v.url)
      toast.success("Location profile saved")
    } catch (err) {
      const fields = err instanceof ClientApiError ? err.errors ?? [] : []
      // The server names a cuisine or category by its id.
      setErrors(Object.fromEntries(fields.map((f) => [f.field ?? "", f.message.replace(/^\S+/, (id) => names[id] ?? id)])))
      toast.error(err instanceof ClientApiError ? err.message : "The profile wasn't saved. Try again.")
    }
  }

  const cuisines = optionsWith(foodTags?.cuisines ?? [], [...inherited.cuisineIds, ...effective.cuisineIds], names)
  const kinds    = optionsWith(categories?.businessCategories ?? [], [...inherited.businessCategoryIds, ...effective.businessCategoryIds], names)

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="grid gap-5 lg:grid-cols-2">
        <FormSection icon={Store} title="Public profile for this location" description="Leave a field blank to show your business profile's">
          {TEXT.map(({ key, label, max, long }) => {
            const props = {
              value: text[key], maxLength: max, placeholder: inherited[key] ?? "", "aria-label": label, "aria-invalid": !!errors[key],
              onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setText((t) => ({ ...t, [key]: e.target.value })),
            }
            return (
              <FormField key={key} label={label} error={errors[key]} hint={text[key].trim() ? "Only at this location" : "From your business profile"}>
                {long ? <Textarea rows={3} className="resize-none" {...props} /> : <Input {...props} />}
              </FormField>
            )
          })}
        </FormSection>

        <FormSection icon={Utensils} title="Images and food" description="Only where this location differs from your business">
          <ImageUploadField kind="logo" shape="square" label="Logo" hint="Without one, your business logo shows." value={logo} onChange={setLogo} disabled={save.isPending} />
          <ImageUploadField kind="cover" shape="wide" label="Cover photo" hint="Without one, your business cover shows." value={cover} onChange={setCover} disabled={save.isPending} />
          <TagMultiSelect
            label="Cuisines" options={cuisines} selected={cuisineIds} onChange={setCuisineIds}
            max={foodTags?.maxCuisines ?? 5} disabled={save.isPending}
            hint="Starts from your business profile. Untick what this location doesn't serve."
            emptyHint="No cuisines are available in your country yet."
          />
          {errors.cuisines && <p className="text-xs text-destructive">{errors.cuisines}</p>}
          {kinds.length > 0 && (
            <TagMultiSelect
              label="Kind of place" options={kinds} selected={categoryIds} onChange={setCategoryIds}
              max={categories?.max ?? 5} disabled={save.isPending}
              hint="Starts from your business profile." emptyHint=""
            />
          )}
          {errors.businessCategories && <p className="text-xs text-destructive">{errors.businessCategories}</p>}
        </FormSection>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={save.isPending} className="gap-2">
          {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}Save location profile
        </Button>
      </div>
    </form>
  )
}
