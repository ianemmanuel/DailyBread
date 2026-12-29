import { Clock, Eye, EyeOff } from "lucide-react"
import { cn } from "@/lib/utils"
import { customerState } from "@/lib/menu/listing"
import type { MenuOffering } from "@/lib/queries/menu"

const LOOK = {
  hidden : { icon: EyeOff, className: "text-warning" },
  shown  : { icon: Clock, className: "text-muted-foreground" },
  selling: { icon: Eye, className: "text-muted-foreground" },
}

/** What customers see of an item at one outlet now, and why not when they don't. */
export function CustomerStateNote({ offering, timezone }: { offering: MenuOffering; timezone: string | null }) {
  const state = customerState(offering, timezone)
  const { icon: Icon, className } = LOOK[state.kind]
  return (
    <span className={cn("mt-0.5 flex items-start gap-1 text-xs", className)}>
      <Icon aria-hidden className="mt-px size-3 shrink-0" />
      <span>{state.text}</span>
    </span>
  )
}
