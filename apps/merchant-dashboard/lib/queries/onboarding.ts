"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { clientFetch } from "@/lib/api/client"
import type {
  MerchantSessionData,
  Country,
  MerchantType,
  MerchantApplicationDetail,
  CreateMerchantApplicationRequest,
  UpdateMerchantApplicationRequest,
  ChangeMerchantApplicationScopeRequest,
  MerchantApplicationPreview,
} from "@repo/types/merchant-app"

export const onboardingKeys = {
  session: ["onboarding", "session"] as const,
  countries: ["onboarding", "countries"] as const,
  merchantTypes: (countryId: string | undefined) => ["onboarding", "merchantTypes", countryId] as const,
  application: ["onboarding", "application"] as const,
  preview: ["onboarding", "preview"] as const,
}

//* ─── Reads ───────────────────────────────────────────────────────────────

export function useMerchantSession(initialData?: MerchantSessionData) {
  return useQuery({
    queryKey: onboardingKeys.session,
    queryFn: () => clientFetch<MerchantSessionData>("/api/onboarding/session"),
    initialData,
  })
}

export function useCountries() {
  return useQuery({
    queryKey: onboardingKeys.countries,
    queryFn: () => clientFetch<{ countries: Country[] }>("/api/onboarding/countries"),
    // Reference/config data — activation is an infrequent admin action.
    staleTime: 5 * 60_000,
    select: (data) => data.countries,
  })
}

export function useMerchantTypes(countryId: string | undefined) {
  return useQuery({
    queryKey: onboardingKeys.merchantTypes(countryId),
    queryFn: () =>
      clientFetch<{ merchantTypes: MerchantType[] }>(
        `/api/onboarding/merchant-types?countryId=${encodeURIComponent(countryId!)}`,
      ),
    enabled: Boolean(countryId),
    staleTime: 5 * 60_000,
    select: (data) => data.merchantTypes,
  })
}

export function useApplication(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: onboardingKeys.application,
    queryFn: () => clientFetch<MerchantApplicationDetail>("/api/onboarding/application"),
    enabled: options?.enabled,
    retry: false,
  })
}

export function useApplicationPreview(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: onboardingKeys.preview,
    queryFn: () => clientFetch<MerchantApplicationPreview>("/api/onboarding/application/preview"),
    enabled: options?.enabled,
  })
}

//* ─── Mutations ──────────────────────────────────────────────────────────

export function useCreateApplication() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateMerchantApplicationRequest) =>
      clientFetch<unknown>("/api/onboarding/application", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: onboardingKeys.application })
      queryClient.invalidateQueries({ queryKey: onboardingKeys.session })
    },
  })
}

export function useUpdateApplication() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateMerchantApplicationRequest) =>
      clientFetch<unknown>("/api/onboarding/application", {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: onboardingKeys.application })
      queryClient.invalidateQueries({ queryKey: onboardingKeys.preview })
      queryClient.invalidateQueries({ queryKey: onboardingKeys.session })
    },
  })
}

export function useChangeApplicationScope() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ChangeMerchantApplicationScopeRequest) =>
      clientFetch<unknown>("/api/onboarding/application/scope", { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: onboardingKeys.application })
      queryClient.invalidateQueries({ queryKey: onboardingKeys.preview })
      queryClient.invalidateQueries({ queryKey: onboardingKeys.session })
    },
  })
}

export function useSubmitApplication() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () =>
      clientFetch<{ id: string; status: string }>("/api/onboarding/application/submit", { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: onboardingKeys.session })
      queryClient.invalidateQueries({ queryKey: onboardingKeys.application })
    },
  })
}

export function useWithdrawApplication() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => clientFetch<unknown>("/api/onboarding/application/withdraw", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["onboarding"] }),
  })
}
