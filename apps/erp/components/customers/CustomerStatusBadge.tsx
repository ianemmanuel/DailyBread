import { CUSTOMER_STATUS } from "@/lib/customers"
import type { CustomerStatus } from "@/types"

export function CustomerStatusBadge({ status }: { status: CustomerStatus }) {
  return <span className={CUSTOMER_STATUS[status].badge}>{CUSTOMER_STATUS[status].label}</span>
}
