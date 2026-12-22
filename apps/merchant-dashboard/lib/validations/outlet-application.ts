import { z } from "zod"

export const outletApplicationSchema = z.object({
  name         : z.string().min(2, "Outlet name must be at least 2 characters"),
  operatingFormatId: z.string().min(1, "Please choose how this outlet operates"),
  cityId       : z.string().min(1, "Please select a city"),
  phone        : z.string().optional(),
  email        : z.string().email("Invalid email address").optional().or(z.literal("")),
  bio          : z.string().max(300, "Max 300 characters").optional(),
  addressLine1 : z.string().min(3, "Street address is required"),
  addressLine2 : z.string().optional(),
  neighborhood : z.string().optional(),
  postalCode   : z.string().optional(),
  latitude     : z
    .number({ invalid_type_error: "Enter a valid latitude" })
    .min(-90,  "Must be between -90 and 90")
    .max(90,   "Must be between -90 and 90"),
  longitude    : z
    .number({ invalid_type_error: "Enter a valid longitude" })
    .min(-180, "Must be between -180 and 180")
    .max(180,  "Must be between -180 and 180"),
  deliveryRadius: z.number().min(0.5, "At least 0.5 km").max(30, "At most 30 km").optional(),
  // Typed in MAJOR units by a human; converted to minor units on submit,
  // which is the only place the currency's scale is known.
  deliveryFee  : z.number().min(0, "Must be 0 or more").optional(),
  minimumOrder : z.number().min(0, "Must be 0 or more").optional(),
})
