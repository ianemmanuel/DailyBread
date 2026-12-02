"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { clientFetch } from "@/lib/api/client"
import { useRefreshServerState } from "./server-refresh"
import type {
  MerchantProfile, UpsertMerchantProfileRequest, MerchantGoLiveStatus, MerchantFoodTagOptions,
} from "@repo/types/merchant-app"

/*
 * Roadmap Phase 5 (CLAUDE.md) — MerchantProfile was 100% unbuilt before this
 * pass (schema-only, zero backend/frontend code anywhere). Same
 * lib/queries hook shape as account-documents.ts/payout.ts.
 */

export const profileKeys = {
  profile     : ["profile"] as const,
  goLiveStatus: ["profile", "goLiveStatus"] as const,
  foodTags    : ["profile", "foodTags"] as const,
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

export function useGoLiveStatus() {
  return useQuery({
    queryKey: profileKeys.goLiveStatus,
    queryFn : () => clientFetch<MerchantGoLiveStatus>("/api/profile/go-live-status"),
  })
}

function invalidateProfile(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: profileKeys.profile })
  queryClient.invalidateQueries({ queryKey: profileKeys.goLiveStatus })
}

export function useUpsertMerchantProfile() {
  const queryClient = useQueryClient()
  // Profile state and publication are go-live readiness; see server-refresh.ts.
  const refreshServer = useRefreshServerState()
  return useMutation({
    mutationFn: (input: UpsertMerchantProfileRequest) =>
      clientFetch<MerchantProfile>("/api/profile", {
        method: "PUT",
        body  : JSON.stringify(input),
      }),
    onSuccess: () => { invalidateProfile(queryClient); refreshServer() },
  })
}

export function usePublishProfile() {
  const queryClient = useQueryClient()
  // Profile state and publication are go-live readiness; see server-refresh.ts.
  const refreshServer = useRefreshServerState()
  return useMutation({
    mutationFn: () => clientFetch<MerchantProfile>("/api/profile/publish", { method: "POST" }),
    onSuccess : () => { invalidateProfile(queryClient); refreshServer() },
  })
}

export function useUnpublishProfile() {
  const queryClient = useQueryClient()
  // Profile state and publication are go-live readiness; see server-refresh.ts.
  const refreshServer = useRefreshServerState()
  return useMutation({
    mutationFn: () => clientFetch<MerchantProfile>("/api/profile/unpublish", { method: "POST" }),
    onSuccess : () => { invalidateProfile(queryClient); refreshServer() },
  })
}
