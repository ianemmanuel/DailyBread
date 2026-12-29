import { useQuery } from "@tanstack/react-query"
import type { ReasonAction } from "@repo/types/enums"

/** What this admin may give as the reason for an action, in one country. */
export interface ReasonChoices {
  reasons       : { code: string; label: string; merchantMessage: string }[]
  /** "Other", with an explanation of its own, is for country and global admins. */
  canUseOther   : boolean
  canEscalate   : boolean
  /** The admin may write their own words instead of a listed reason's. */
  canAddWords   : boolean
  otherMinLength: number
}

async function fetchChoices(action: ReasonAction, countryId: string): Promise<ReasonChoices> {
  const res  = await fetch(`/api/action-reasons/choices?${new URLSearchParams({ action, countryId })}`)
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.message ?? "Couldn't load the reasons")
  return json.data
}

/** The country is the one of what is decided on, never the admin's: its own reasons
 *  replace the platform's, and another country's are never offered. */
export function useReasonChoices(action: ReasonAction, countryId: string) {
  return useQuery({
    queryKey : ["action-reasons", action, countryId],
    queryFn  : () => fetchChoices(action, countryId),
    staleTime: 60_000,
  })
}
