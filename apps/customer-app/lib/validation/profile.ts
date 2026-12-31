import { z } from "zod"

/*
 * The customer's own details: names and phone.
 *
 * Tells someone EARLY and decides nothing: the rules are the Go backend's
 * (its customer/internal/profile), which checks all of it again. Every field may
 * be left empty: nobody has to give a name or a number.
 */

const name = z
  .string()
  .trim()
  .max(60, "Keep it to 60 characters or fewer.")
  .refine((v) => v === "" || /\p{L}/u.test(v), "A name needs at least one letter.")

/* The country code is asked for, never guessed: a customer may live in one of our
 * countries and carry a phone from another. */
const PHONE = /^\+[1-9]\d{6,14}$/

/** `current` is the number on file: one saved before country codes were asked for
 *  is only checked once it is changed. */
export function profileFormSchema(current: string | null) {
  return z.object({
    firstName: name,
    lastName : name,
    phone    : z.string().trim().refine(
      (v) => v === "" || v === current || PHONE.test(v.replace(/[\s\-().]/g, "")),
      "Start with + and the country code, such as +254 700 000 000.",
    ),
  })
}

export type ProfileFormValues = z.infer<ReturnType<typeof profileFormSchema>>
