import type { GeographicRestrictionState } from "@repo/types/admin-app"
import { STATE_META } from "./restrictions"

export function RestrictionStateBadge({ state }: { state: GeographicRestrictionState }) {
  const m = STATE_META[state]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span>
}
