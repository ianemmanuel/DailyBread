"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { clientFetch } from "@/lib/api/client"
import { useRefreshServerState } from "./server-refresh"
import type {
  MerchantProfile, UpsertMerchantProfileRequest, MerchantFoodTag, MerchantFoodTagOptions, OutletProfile, SaveOutletProfileRequest,
} from "@repo/types/merchant-app"

/*
 * Roadmap Phase 5 (CLAUDE.md) — MerchantProfile was 100% unbuilt before this
 * pass (schema-only, zero backend/frontend code anywhere). Same
 * lib/queries hook shape as account-documents.ts/payout.ts.
 */

export const profileKeys = {
  profile : ["profile"] as const,
  foodTags: ["profile", "foodTags"] as const,
}

export function useMerchantProfile() {
  return useQuery({
    queryKey: profileKeys.profile,
    queryFn : () => clientFetch<MerchantProfile | null>("/api/profile"),
  })
}

/*
 * The cuisines and dietary tags this merchant's country offers. Admin-curated
 * reference data, so it is cached for the session rather than refetched on
 * every form mount — the proxy route caches it server-side too.
 */
export function useMerchantFoodTags() {
  return useQuery({
    queryKey: profileKeys.foodTags,
    queryFn : () => clientFetch<MerchantFoodTagOptions>("/api/profile/food-tags"),
    staleTime: 5 * 60 * 1000,
  })
}

export function useUpsertMerchantProfile() {
  const queryClient = useQueryClient()
  // The profile is part of the setup status; see server-refresh.ts.
  const refreshServer = useRefreshServerState()
  return useMutation({
    mutationFn: (input: UpsertMerchantProfileRequest) =>
      clientFetch<MerchantProfile>("/api/profile", {
        method: "PUT",
        body  : JSON.stringify(input),
      }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: profileKeys.profile }); refreshServer() },
  })
}

/** The business categories the merchant's country offers. Empty until an admin enables some. */
export function useBusinessCategories() {
  return useQuery({
    queryKey : ["profile", "businessCategories"] as const,
    queryFn  : () => clientFetch<{ businessCategories: MerchantFoodTag[]; max: number }>("/api/profile/business-categories"),
    staleTime: 5 * 60 * 1000,
  })
}

/** What one outlet says in place of the business profile. */
export function useSaveOutletProfile(outletId: string) {
  const refreshServer = useRefreshServerState()
  return useMutation({
    mutationFn: (input: SaveOutletProfileRequest) =>
      clientFetch<OutletProfile>(`/api/outlets/${encodeURIComponent(outletId)}/profile`, { method: "PUT", body: JSON.stringify(input) }),
    onSuccess: refreshServer,
  })
}
