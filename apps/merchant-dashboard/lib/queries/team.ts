"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { clientFetch } from "@/lib/api/client"

/*
 * The merchant's team (merchant PLAN 1.5): the Go backend's members API
 * through this app's /api/team proxies. The server decides who may do what;
 * these hooks only carry the request.
 */

export type MerchantRole = "MERCHANT_ADMIN" | "OUTLET_MANAGER" | "STAFF"
export type MemberStatus = "INVITED" | "ACTIVE" | "REMOVED"

export interface TeamMember {
  id            : string
  merchantUserId: string | null
  email         : string
  role          : MerchantRole
  status        : MemberStatus
  outletScope   : "ALL" | "RESTRICTED"
  outletIds     : string[]
  joinedAt      : string | null
  invitation    : { id: string; expiresAt: string; expired: boolean } | null
  isYou         : boolean
  createdAt     : string
  updatedAt     : string
}

export interface MemberAccessInput {
  role       : MerchantRole
  outletScope: "ALL" | "RESTRICTED"
  outletIds  : string[]
}

export const teamKeys = { members: ["team", "members"] as const }

export function useTeam() {
  return useQuery({
    queryKey: teamKeys.members,
    queryFn : async () => (await clientFetch<{ members: TeamMember[] }>("/api/team")).members,
  })
}

function useTeamMutation<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: teamKeys.members }) })
}

export const useInviteMember = () =>
  useTeamMutation((v: MemberAccessInput & { email: string }) =>
    clientFetch<{ inviteUrl?: string }>("/api/team/invitations", { method: "POST", body: JSON.stringify(v) }))

export const useChangeMember = () =>
  useTeamMutation((v: MemberAccessInput & { id: string }) =>
    clientFetch(`/api/team/${v.id}`, { method: "PATCH", body: JSON.stringify({ role: v.role, outletScope: v.outletScope, outletIds: v.outletIds }) }))

export const useRemoveMember = () =>
  useTeamMutation((id: string) => clientFetch(`/api/team/${id}`, { method: "DELETE" }))

export const useResendInvitation = () =>
  useTeamMutation((id: string) => clientFetch(`/api/team/${id}/invitation`, { method: "POST", body: "{}" }))

export const useRevokeInvitation = () =>
  useTeamMutation((id: string) => clientFetch(`/api/team/${id}/invitation`, { method: "DELETE" }))

export const useLeaveTeam = () =>
  useTeamMutation<void>(() => clientFetch("/api/team/leave", { method: "POST", body: "{}" }))
