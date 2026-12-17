import { z } from "zod"

//* Create city: a name and an optional map centre. There is no timezone and no code:
//* a City is a locality, not the market (Go ADR-0003 §2.3); the market's clock is
//* its MarketplaceArea's.
export const createCitySchema = z.object({
  name     : z.string().min(2, "City name must be at least 2 characters").max(100),
  latitude : z.number({ required_error: "Click the map to place the city's pin" }),
  longitude: z.number({ required_error: "Click the map to place the city's pin" }),
})

export type CreateCityFormValues = z.infer<typeof createCitySchema>
