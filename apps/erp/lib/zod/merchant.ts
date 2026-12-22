import { z } from "zod"

export const suspendMerchantSchema = z.object({
  reason: z.string().min(5, "Please provide a reason"),
})

export type SuspendMerchantInput = z.infer<typeof suspendMerchantSchema>

export const banMerchantSchema = z.object({
  reason: z.string().min(10, "Please provide a detailed reason for the ban"),
})

export type BanMerchantInput = z.infer<typeof banMerchantSchema>