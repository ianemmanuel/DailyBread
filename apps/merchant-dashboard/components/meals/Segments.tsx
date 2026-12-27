import { cn } from "@/lib/utils"

/*
 * A choice between a few named options, all visible. Used instead of a bare
 * switch: the state reads at a glance and the tap target is large.
 */
export function Segments<T extends string>({ value, onChange, options, label, labelledBy, compact, disabled }: {
  value      : T
  onChange   : (value: T) => void
  options    : { value: T; label: string; /** Its colours while chosen. */ active?: string }[]
  label     ?: string
  labelledBy?: string
  compact   ?: boolean
  disabled  ?: boolean
}) {
  return (
    <div
      className={cn("inline-flex shrink-0 rounded-lg border border-border p-0.5", !compact && "w-full")}
      role="group"
      aria-label={label}
      aria-labelledby={labelledBy}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => !active && onChange(option.value)}
            className={cn(
              "flex-1 whitespace-nowrap rounded-md font-medium transition-colors disabled:opacity-60",
              compact ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
              // The active option keeps the default cursor: a pointer there
              // would promise an action that does nothing.
              active
                ? cn("cursor-default", option.active ?? "bg-primary text-primary-foreground")
                : "cursor-pointer text-muted-foreground hover:bg-muted",
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/** Available or sold out. Sold out is grey, not red: it is normal service. */
export function AvailabilityToggle({ isAvailable, name, disabled, onChange }: {
  isAvailable: boolean
  name       : string
  disabled  ?: boolean
  onChange   : (next: boolean) => void
}) {
  return (
    <Segments
      compact
      label={`${name} availability`}
      value={isAvailable ? "on" : "off"}
      disabled={disabled}
      onChange={(v) => onChange(v === "on")}
      options={[
        { value: "on",  label: "Available", active: "bg-success-strong text-white" },
        { value: "off", label: "Sold out",  active: "bg-muted-foreground text-background" },
      ]}
    />
  )
}
