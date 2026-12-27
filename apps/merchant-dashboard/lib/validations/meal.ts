import { z } from "zod"
import type { MenuLimits } from "@/lib/queries/menu"

/*
 * Item validation: a PREVIEW of the Go backend's rules, so a merchant finds out
 * before they submit. The limits are the backend's own (the catalogue context
 * serves them), so a counter and a refusal can never disagree.
 */

/*
 * Price is validated as TEXT here and converted to minor units at submit.
 *
 * A number input would let the browser decide what "1,250" means, and a zod
 * number schema cannot know how many decimals the merchant's currency has — that
 * comes from Currency.minorUnitDigits, which is 0 for UGX and 3 for KWD. So the
 * shape is checked here and the scale is applied by toMinorUnits, which is the
 * one place that knows the currency.
 */
const priceText = z
  .string()
  .trim()
  .min(1, "Add a price")
  .refine((v) => /^[\d\s,]*\.?\d*$/.test(v), "Use numbers only, for example 1250.00")
  .refine((v) => Number(v.replace(/[\s,]/g, "")) > 0, "The price has to be more than zero")

const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be ${max} characters or fewer`)

const mealSchema = (limits: MenuLimits) => z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give it a name")
    .max(limits.name, `The name must be ${limits.name} characters or fewer`),

  description: optionalText(limits.description, "Description"),
  portionSize: optionalText(limits.portionSize, "Portion size"),
  ingredients: optionalText(limits.ingredients, "Ingredients"),

  /*
   * Minutes, as typed. Empty is a real answer and the default: a merchant who
   * hasn't said is different from one who said zero.
   */
  prepTime: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d+$/.test(v), "Use whole minutes, for example 20")
    .refine((v) => v === "" || Number(v) >= 1, "Leave it empty if you'd rather not say")
    .refine((v) => v === "" || Number(v) <= limits.prepTimeMinutes, `Keep it to ${limits.prepTimeMinutes} minutes or fewer`),

  price: priceText,
})

type Checked = z.infer<ReturnType<typeof mealSchema>>
export type MealFormErrors = Partial<Record<keyof Checked | "typeId", string>>

/** One message per field, in the shape the form holds its errors. */
export function validateMeal(values: Record<keyof Checked, string>, limits: MenuLimits): MealFormErrors {
  const result = mealSchema(limits).safeParse(values)
  if (result.success) return {}

  const errors: MealFormErrors = {}
  for (const issue of result.error.issues) {
    const field = issue.path[0] as keyof MealFormErrors | undefined
    if (field && !errors[field]) errors[field] = issue.message
  }
  return errors
}
