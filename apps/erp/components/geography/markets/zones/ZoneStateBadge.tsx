import type { OperationalZoneState } from "@repo/types/admin-app"

const META: Record<OperationalZoneState, { label: string; cls: string }> = {
  DRAFT  : { label: "Draft",   cls: "bg-slate-100 text-slate-700 ring-slate-300" },
  ACTIVE : { label: "Active",  cls: "bg-emerald-50 text-emerald-800 ring-emerald-300" },
  RETIRED: { label: "Retired", cls: "bg-zinc-100 text-zinc-500 ring-zinc-300" },
}

export function ZoneStateBadge({ state }: { state: OperationalZoneState }) {
  const m = META[state]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span>
}
