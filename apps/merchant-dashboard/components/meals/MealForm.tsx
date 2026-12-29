"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, CircleDollarSign, ImageIcon, Loader2, MapPin, Plus, Save, Tag, UtensilsCrossed, Wheat } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { FormField, FormSection } from "@/components/dashboard/form"
import { TagMultiSelect } from "@/components/profile/TagMultiSelect"
import { errorText, isConflict, isUnseenChange } from "@/lib/menu/errors"
import { definitionOf, newSlot, NOT_OFFERED, offeringState, saveOnLatest, slotDrafts, slotsOf, withOwn, type OfferingDraft, type SlotDraft } from "@/lib/menu/item-form"
import { releasePreview } from "@/lib/menu/media"
import { formatPrice, fromMinorUnits, toMinorUnits } from "@/lib/menu/money"
import { describePrice, listPrice } from "@/lib/menu/pricing"
import {
  fetchMenuItem, useCreateMenuItem, useCreateMenuSection, useOptionGroups, useSetMenuItemStatus, useUpdateMenuItem,
  type AllergenPayload, type ItemPayload, type LibraryGroup, type MenuContext, type MenuItem, type MenuTaxContext, type OfferingChange, type PriceRule,
} from "@/lib/queries/menu"
import { validateMeal, type MealFormErrors } from "@/lib/validations/meal"
import { AllergenPicker } from "./AllergenPicker"
import { ComboSlots } from "./ComboSlots"
import { ConflictNotice } from "./ConflictNotice"
import { MealGroupPicker } from "./MealGroupPicker"
import { MealImageGallery, type MealImageValue } from "./MealImageGallery"
import { OfferingFields } from "./MealOfferings"
import { ModifierGroupSheet } from "./ModifierGroupSheet"
import { MoneyInput } from "./MoneyInput"
import { PendingNotice } from "./PendingNotice"
import { PricePreview } from "./PricePreview"

/*
 * Create or edit one item.
 *
 * 1. PRICE IS TYPED IN MAJOR UNITS AND SENT IN MINOR UNITS. The scale is the
 *    merchant's own currency's and never assumed to be 2: UGX has none, KWD
 *    has three.
 * 2. AN ITEM IS WRITTEN ONCE AND SOLD AT CHOSEN OUTLETS. Creating it asks where
 *    too; afterwards that is its own save (MealOfferings).
 * 3. A NEW ITEM IS A DRAFT until it is put on the menu, so half an item can be
 *    saved: customers see nothing of it.
 * 4. A save sends the version the merchant opened. If somebody else edited it,
 *    what was typed stays and they are offered the latest version.
 *
 * 5. A COMBO is an item too: one price, made of parts instead of options. Which
 *    of the two an item is, is settled when it is made.
 *
 * The page keys this form on the item's definition, so it starts again from
 * what the server holds after a save, and only then.
 */
interface Props {
  context: MenuContext
  tax    : MenuTaxContext | null
  /** Absent for create. */
  item  ?: MenuItem
  /** Create a combo. An item knows by itself. */
  combo ?: boolean
}

export function MealForm({ context, tax, item, combo = false }: Props) {
  const isCombo = item?.isCombo ?? combo
  const router = useRouter()
  const { currency, limits } = context
  const dishTypes = withOwn(context.dishTypes, item?.dishTypes)
  const createItem    = useCreateMenuItem()
  const updateItem    = useUpdateMenuItem(item?.id ?? "")
  const setStatus     = useSetMenuItemStatus()
  const createSection = useCreateMenuSection()
  const library       = useOptionGroups()

  const [values, setValues] = React.useState(() => ({
    name       : item?.name ?? "",
    description: item?.description ?? "",
    portionSize: item?.portionSize ?? "",
    ingredients: item?.ingredients ?? "",
    prepTime   : item?.prepTimeMinutes != null ? String(item.prepTimeMinutes) : "",
    price      : item ? fromMinorUnits(item.basePriceMinor, currency) : "",
  }))
  // The parts that are ids are held as the save sends them.
  const [picked, setPicked] = React.useState<Pick<ItemPayload, "typeId" | "sectionId" | "cuisineIds" | "dietaryTagIds" | "dishTypeIds" | "groupIds">>(
    () => {
      if (!item) return { typeId: null, sectionId: null, cuisineIds: [], dietaryTagIds: [], dishTypeIds: [], groupIds: [] }
      const { typeId, sectionId, cuisineIds, dietaryTagIds, dishTypeIds, groupIds } = definitionOf(item)
      return { typeId, sectionId, cuisineIds, dietaryTagIds, dishTypeIds, groupIds }
    })
  const [allergens, setAllergens] = React.useState<AllergenPayload>(() => (item ? definitionOf(item).allergens : null))
  const [images, setImages] = React.useState<MealImageValue[]>(
    () => item?.images.map((i) => ({ id: i.id, url: i.url, isLocal: false })) ?? [])
  const [slots, setSlots] = React.useState<SlotDraft[]>(() => (item ? slotDrafts(item, currency) : isCombo ? [newSlot(), newSlot()] : []))
  // A single location is chosen already: it would be a question with one answer.
  const [offerings, setOfferings] = React.useState<OfferingDraft>(
    () => (context.outlets.length === 1 ? { [context.outlets[0]!.id]: { ...NOT_OFFERED, offered: true } } : {}))

  const [errors, setErrors] = React.useState<MealFormErrors>({})
  const [sheet, setSheet] = React.useState<LibraryGroup | "new" | null>(null)
  const [newSections, setNewSections] = React.useState<{ id: string; name: string }[]>([])
  const [saving, setSaving] = React.useState<"draft" | "active" | null>(null)
  const [conflict, setConflict] = React.useState(false)

  /* Local previews are object URLs; free them when the form goes away. */
  const shown = React.useRef(images)
  React.useEffect(() => { shown.current = images }, [images])
  React.useEffect(() => () => shown.current.forEach((i) => { if (i.isLocal) releasePreview(i.url) }), [])

  function set(field: keyof typeof values, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }))
    // A message that outlives its problem trains a merchant to ignore messages.
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev))
  }
  const pick = (changes: Partial<typeof picked>) => setPicked((prev) => ({ ...prev, ...changes }))

  const previewPrice = toMinorUnits(values.price, currency)

  /** Where a new item is sold, or null when a typed price is no amount. */
  function chosenOfferings(): OfferingChange[] | null {
    const out: OfferingChange[] = []
    for (const outlet of context.outlets) {
      const state = offeringState(offerings[outlet.id], currency)
      if (!state) { toast.error(`Enter a price for ${outlet.name}, or choose “Same price”.`); return null }
      if (state.offered) out.push({ outletId: outlet.id, ...state })
    }
    return out
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const activate = !item && ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "active"

    const found = validateMeal(values, limits)
    if (!picked.typeId && (activate || item?.status === "ACTIVE")) found.typeId = "Say what type of item it is before it goes on the menu"
    setErrors(found)
    if (Object.keys(found).length > 0 || previewPrice === null) {
      toast.error("Check the highlighted fields")
      return
    }

    const parts = slotsOf(slots, currency)
    if ("problem" in parts) { toast.error(parts.problem); return }

    const body: ItemPayload = {
      name           : values.name.trim(),
      description    : values.description.trim() || null,
      portionSize    : values.portionSize.trim() || null,
      ingredients    : values.ingredients.trim() || null,
      // Empty stays null rather than 0: "hasn't said" is its own answer.
      prepTimeMinutes: values.prepTime.trim() ? Number(values.prepTime) : null,
      basePriceMinor : previewPrice,
      ...picked,
      slots          : parts.slots,
      allergens,
      images: images.map((i) => (i.isLocal ? { uploadId: i.id } : { id: i.id })),
    }
    const sold = item ? [] : chosenOfferings()
    if (!sold) return

    setSaving(activate ? "active" : "draft")
    try {
      if (item) {
        await saveOnLatest(item, (expectedUpdatedAt) => updateItem.mutateAsync({ ...body, expectedUpdatedAt, acknowledgedChanges: item.pendingChange ? [item.pendingChange.id] : [] }), () => fetchMenuItem(item.id))
        setConflict(false)
        toast.success("Item updated")
        router.refresh()
        return
      }
      const created = await createItem.mutateAsync({ ...body, isCombo, offerings: sold })
      if (activate) await putOnMenu(created)
      else toast.success("Saved as a draft. Customers don't see it yet.")
      router.push(`/meals/${created.id}`)
    } catch (err) {
      if (isConflict(err)) setConflict(true)
      else toast.error(errorText(err, "Couldn't save the item"))
      // Shows the scheduled change; what was typed stays.
      if (isUnseenChange(err)) router.refresh()
    } finally {
      setSaving(null)
    }
  }

  /** The draft exists already, so a refusal here loses nothing: it is said, and
   *  the item's own page has the button again. */
  async function putOnMenu(created: MenuItem) {
    try {
      await setStatus.mutateAsync({ itemId: created.id, status: "ACTIVE", expectedUpdatedAt: created.updatedAt })
      toast.success("On your menu")
    } catch (err) {
      toast.error(`Saved as a draft, but it isn't on the menu yet. ${errorText(err, "Try again from its page.")}`)
    }
  }

  const types = item?.type && !context.types.some((t) => t.id === item.type!.id)
    ? [...context.types, { id: item.type.id, name: `${item.type.name} (no longer offered)` }]
    : context.types
  const sections = [...context.sections, ...newSections.filter((n) => !context.sections.some((s) => s.id === n.id))]
  const text = (field: "name" | "description" | "portionSize" | "ingredients") => ({
    value    : values[field],
    onChange : (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(field, e.target.value),
    maxLength: limits[field],
  })
  const counter = (field: "name" | "description" | "portionSize" | "ingredients") => `${values[field].length}/${limits[field]}`

  return (
    <>
      <form onSubmit={submit} className="space-y-4">
        {conflict && <ConflictNotice onReload={() => { setConflict(false); router.refresh() }} />}

        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <div className="space-y-4">
            <FormSection icon={UtensilsCrossed} title="The item" description="What customers see first. Keep the name to what it is, not how it's cooked.">
              <FormField label="Name" required counter={counter("name")} error={errors.name}>
                <Input {...text("name")} placeholder="Chicken Biryani" />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Type" error={errors.typeId} hint="What kind of item it is. Needed before it goes on the menu.">
                  <Select value={picked.typeId ?? ""} onValueChange={(typeId) => { pick({ typeId }); setErrors((prev) => ({ ...prev, typeId: undefined })) }}>
                    <SelectTrigger className="w-full" aria-label="Type"><SelectValue placeholder="Choose a type" /></SelectTrigger>
                    <SelectContent>{types.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
                  </Select>
                </FormField>
                <FormField label="Menu section" hint="Groups this item on your menu.">
                  <SectionField
                    value={picked.sectionId}
                    sections={sections}
                    onChange={(sectionId) => pick({ sectionId })}
                    maxLength={limits.sectionName}
                    onCreate={async (name) => {
                      try {
                        const section = await createSection.mutateAsync(name)
                        setNewSections((prev) => [...prev, section])
                        pick({ sectionId: section.id })
                        return true
                      } catch (err) {
                        toast.error(errorText(err, "Couldn't add that section"))
                        return false
                      }
                    }}
                  />
                </FormField>
              </div>

              <FormField label="Description" counter={counter("description")} error={errors.description} hint="What makes it worth ordering.">
                <Textarea {...text("description")} className="min-h-24" placeholder="Slow-cooked basmati with marinated chicken, served with kachumbari." />
              </FormField>
              {/* Free text beside the price: it changes nothing about price or
                  options. A choice of sizes is an option group, not this. */}
              <FormField
                label="Portion size"
                counter={counter("portionSize")}
                error={errors.portionSize}
                hint="How much a customer gets, e.g. Serves 2 or 500 g. If customers choose between sizes, add a Size group under Options instead."
              >
                <Input {...text("portionSize")} placeholder="e.g. Serves 1" />
              </FormField>
            </FormSection>

            <FormSection icon={CircleDollarSign} title="Price" description={`Set in ${currency.code}. This is what a customer pays before any delivery fee.`}>
              <FormField label="Price" required error={errors.price}>
                <MoneyInput
                  currency={currency}
                  label="Price"
                  value={values.price}
                  onChange={(e) => set("price", e.target.value)}
                  aria-invalid={!!errors.price}
                  className="font-medium"
                  placeholder={currency.minorUnitDigits === 0 ? "1250" : `1250.${"0".repeat(currency.minorUnitDigits)}`}
                />
              </FormField>
              {previewPrice !== null && previewPrice > 0 && <PricePreview priceMinor={previewPrice} currency={currency} tax={tax} />}
              <PendingNotice change={item?.pendingChange ?? null} currency={currency} />
              <FormField label="Prep time" error={errors.prepTime} hint="Roughly how long until this is ready. Leave it empty if it varies too much to say.">
                <div className="flex items-center gap-2">
                  <Input value={values.prepTime} onChange={(e) => set("prepTime", e.target.value)} inputMode="numeric" placeholder="20" className="w-24 tabular-nums" />
                  <span className="text-sm text-muted-foreground">minutes</span>
                </div>
              </FormField>
            </FormSection>
          </div>

          <div className="space-y-4">
            <FormSection
              icon={ImageIcon}
              title="Photos"
              description="Items with a photo get ordered far more often. One good shot beats five poor ones."
              aside={<span className="shrink-0 text-xs tabular-nums text-muted-foreground">{images.length}/{limits.images}</span>}
            >
              <MealImageGallery value={images} onChange={setImages} max={limits.images} disabled={saving !== null} />
            </FormSection>

            <FormSection icon={Wheat} title="Ingredients and allergens" description="What someone with an allergy needs to know before they order.">
              <FormField label="Ingredients" counter={counter("ingredients")} error={errors.ingredients}>
                <Textarea {...text("ingredients")} className="min-h-20" placeholder="Basmati rice, chicken, yoghurt, onion, spices" />
              </FormField>
              <AllergenPicker
                value={allergens}
                onChange={setAllergens}
                options={context.allergens}
                declared={item?.allergens ?? null}
                covers="Cover the item and every choice of its own options. An add-on has its own declaration."
                disabled={saving !== null}
              />
            </FormSection>

            <FormSection icon={Tag} title="Tags" description="How customers filter and find this item.">
              {/* Nothing to choose from is nothing to ask. */}
              {dishTypes.length > 0 && (
                <TagMultiSelect
                  label="Dish types"
                  hint="The form the dish takes, not where it comes from."
                  options={dishTypes}
                  selected={picked.dishTypeIds}
                  onChange={(dishTypeIds) => pick({ dishTypeIds })}
                  max={limits.dishTypes}
                  emptyHint=""
                  disabled={saving !== null}
                />
              )}
              <TagMultiSelect
                label="Cuisines"
                hint=""
                options={withOwn(context.cuisines, item?.cuisines)}
                selected={picked.cuisineIds}
                onChange={(cuisineIds) => pick({ cuisineIds })}
                max={limits.cuisines}
                emptyHint="No cuisines are available in your country yet."
                disabled={saving !== null}
              />
              <TagMultiSelect
                label="Dietary tags"
                tone="dietary"
                hint="A dietary tag is a promise. Only tick what the kitchen can guarantee."
                options={withOwn(context.dietaryTags, item?.dietaryTags)}
                selected={picked.dietaryTagIds}
                onChange={(dietaryTagIds) => pick({ dietaryTagIds })}
                max={limits.dietaryTags}
                emptyHint="No dietary tags are available in your country yet."
                disabled={saving !== null}
              />
            </FormSection>
          </div>
        </div>

        {isCombo ? <ComboSlots value={slots} onChange={setSlots} currency={currency} limits={limits} disabled={saving !== null} /> : <MealGroupPicker
          currency={currency}
          value={picked.groupIds}
          onChange={(groupIds) => pick({ groupIds })}
          library={library.data}
          failed={library.isError}
          known={item?.groups ?? []}
          max={limits.groupsPerItem}
          onCreate={() => setSheet("new")}
          onEdit={setSheet}
          disabled={saving !== null}
        />}

        {!item && (
          <FormSection icon={MapPin} title="Where it's sold" description="Pick the locations that serve this item, and how each prices it. A difference follows the main price when that changes.">
            {context.outlets.length === 0
              ? <p className="text-sm text-muted-foreground">You have no location yet. Save the item now and choose where it&apos;s sold later.</p>
              : (
                <OfferingFields
                  outlets={context.outlets.filter((o) => o.status !== "DECOMMISSIONED")}
                  value={offerings}
                  onChange={setOfferings}
                  currency={currency}
                  baseMinor={previewPrice}
                  disabled={saving !== null}
                />
              )}
          </FormSection>
        )}

        {/* The actions END the form and scroll with it: pinned to the viewport
            they read as page chrome, and take height a phone needs. */}
        <div className="rounded-2xl border border-border bg-card px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 basis-60 text-xs text-muted-foreground">
              {item ? <Reach item={item} price={previewPrice} currency={currency} /> : <><span className="text-destructive">*</span> Required. A draft can be finished later.</>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" className="rounded-full" onClick={() => router.push("/meals")} disabled={saving !== null}>Cancel</Button>
              {/* First in the form, so Enter saves a draft and never publishes. */}
              <Button type="submit" value="draft" variant={item ? "default" : "outline"} className="rounded-full" disabled={saving !== null}>
                {saving === "draft" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                {item ? "Save changes" : "Save as draft"}
              </Button>
              {!item && (
                <Button type="submit" value="active" className="rounded-full" disabled={saving !== null}>
                  {saving === "active" ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                  Put on the menu
                </Button>
              )}
            </div>
          </div>
        </div>
      </form>

      {/* OUTSIDE the <form>: a sheet is portalled in the DOM, but React bubbles
          its submit along the React tree and would save the item too. */}
      <ModifierGroupSheet
        context={context}
        group={sheet}
        onClose={() => setSheet(null)}
        onSaved={(group) => setPicked((prev) => (prev.groupIds.includes(group.id) ? prev : { ...prev, groupIds: [...prev.groupIds, group.id] }))}
        onReload={async () => {
          const { data } = await library.refetch()
          setSheet((was) => data?.find((g) => was !== null && was !== "new" && g.id === was.id) ?? null)
        }}
      />
    </>
  )
}

function describeAt(main: number | null, rule: PriceRule, currency: MenuContext["currency"]) {
  const price = main && listPrice(main, rule)
  return price ? formatPrice(price, currency) : describePrice(rule, currency)
}

/** Which outlets a save reaches, and at what price. */
function Reach({ item, price, currency }: { item: MenuItem; price: number | null; currency: MenuContext["currency"] }) {
  if (item.offerings.length === 0) return <>Not sold at any location yet.</>
  return (
    <>
      Saving changes this item at{" "}
      {item.offerings.map((o, i) => (
        <React.Fragment key={o.id}>
          {i > 0 && ", "}
          <span className="text-foreground">{o.outletName}</span>
          {" "}({o.price.mode === "EXACT"
            ? `its own price, ${formatPrice(o.price.amountMinor, currency)}`
            : describeAt(price, o.price, currency)})
        </React.Fragment>
      ))}.
    </>
  )
}

function SectionField({ value, sections, onChange, onCreate, maxLength }: {
  value    : string | null
  sections : { id: string; name: string }[]
  onChange : (sectionId: string | null) => void
  onCreate : (name: string) => Promise<boolean>
  maxLength: number
}) {
  const [name, setName] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  async function add() {
    if (!name?.trim()) return
    setBusy(true)
    if (await onCreate(name.trim())) setName(null)
    setBusy(false)
  }

  if (name !== null) {
    return (
      <div className="flex gap-1.5">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Starters"
          aria-label="New section"
          maxLength={maxLength}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); void add() }
            if (e.key === "Escape") setName(null)
          }}
        />
        <Button type="button" size="icon" className="shrink-0" disabled={busy || !name.trim()} onClick={add} aria-label="Save section">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
        </Button>
      </div>
    )
  }
  return (
    <div className="flex gap-1.5">
      <Select value={value ?? "none"} onValueChange={(v) => onChange(v === "none" ? null : v)}>
        <SelectTrigger className="min-w-0 flex-1" aria-label="Menu section"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="none">No section</SelectItem>
          {sections.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button type="button" variant="outline" size="icon" className="shrink-0" onClick={() => setName("")} aria-label="Add a section">
        <Plus className="size-4" />
      </Button>
    </div>
  )
}
