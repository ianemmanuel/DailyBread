import type { MarketplaceAreaState } from "@repo/types/admin-app"

const META: Record<MarketplaceAreaState, { label: string; cls: string }> = {
  DRAFT     : { label: "Draft",      cls: "bg-slate-100 text-slate-700 ring-slate-300" },
  AUTHORIZED: { label: "Authorized", cls: "bg-teal-50 text-teal-800 ring-teal-300" },
  RETIRED   : { label: "Retired",    cls: "bg-zinc-100 text-zinc-500 ring-zinc-300" },
}

export function AreaStateBadge({ state }: { state: MarketplaceAreaState }) {
  const m = META[state]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${m.cls}`}>{m.label}</span>
}
