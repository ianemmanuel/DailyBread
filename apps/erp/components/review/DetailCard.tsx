import type { ReactNode } from "react"

export function DetailCard({ title, fields }: { title: string; fields: [string, ReactNode][] }) {
  return (
    <div className="admin-card space-y-4">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        {fields.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 break-words text-sm text-foreground">{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
