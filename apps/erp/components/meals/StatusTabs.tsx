import Link from "next/link"

/** One filter as tabs, with "All" first. The other filters are kept. */
export function StatusTabs({ path, kept, value, options }: {
  path: string; kept: Record<string, string>; value: string; options: { value: string; label: string }[]
}) {
  const others = Object.fromEntries(Object.entries(kept).filter(([k]) => k !== "status"))
  return (
    <div className="flex w-fit flex-wrap items-center gap-1.5 rounded-full border border-border/70 bg-muted/30 p-1">
      {[{ value: "", label: "All" }, ...options].map((o) => (
        <Link
          key={o.value} href={`${path}?${new URLSearchParams({ ...others, ...(o.value && { status: o.value }) })}`}
          aria-current={value === o.value ? "page" : undefined}
          className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
            value === o.value ? "bg-card text-foreground shadow-[var(--shadow-xs)]" : "text-muted-foreground hover:text-foreground"}`}
        >
          {o.label}
        </Link>
      ))}
    </div>
  )
}
