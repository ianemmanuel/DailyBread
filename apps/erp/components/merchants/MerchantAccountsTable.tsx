import Link from "next/link"
import { Store } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/shared/EmptyState"
import { TablePagination } from "@/components/shared/TablePagination"
import { getInitials } from "@/lib/initials"
import type { MerchantListResult } from "@/types"

interface Props {
  result  : MerchantListResult | null
  page    : string
  search  : string
  status  : string
  /** Country filter value (a slug) — preserved across pagination links */
  country?: string
  /** Category filter value (a merchantTypeId) — preserved across pagination links */
  category?: string
  sort?   : string
  dir?    : string
}

function StatusBadge({ status }: { status: string }) {
  const cls: Record<string, string> = {
    ACTIVE   : "badge-success",
    SUSPENDED: "badge-warning",
    BANNED   : "badge-danger",
  }
  const label: Record<string, string> = {
    ACTIVE   : "Active",
    SUSPENDED: "Suspended",
    BANNED   : "Banned",
  }
  return <span className={cls[status] ?? "badge-neutral"}>{label[status] ?? status}</span>
}

export function MerchantAccountsTable({ result, page, search, status, country, category, sort, dir }: Props) {
  if (!result || result.accounts.length === 0) {
    return (
      <EmptyState
        icon={Store}
        title="No accounts found"
        description="Try adjusting your search or filter criteria."
      />
    )
  }

  return (
    <div className="admin-card overflow-hidden p-0">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/30 hover:bg-muted/30">
              <TableHead className="text-xs uppercase tracking-wide">Business</TableHead>
              <TableHead className="hidden text-xs uppercase tracking-wide sm:table-cell">Type</TableHead>
              <TableHead className="hidden text-xs uppercase tracking-wide md:table-cell">Country</TableHead>
              <TableHead className="text-xs uppercase tracking-wide">Status</TableHead>
              <TableHead className="hidden text-xs uppercase tracking-wide lg:table-cell">Joined</TableHead>
              <TableHead className="text-right text-xs uppercase tracking-wide">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.accounts.map((acc) => (
              <TableRow key={acc.id} className="hover:bg-muted/10">
                <TableCell>
                  <Link href={`/merchants/accounts/${acc.id}`} className="group flex items-center gap-3">
                    <div className="avatar-circle h-9 w-9 text-xs">
                      {getInitials(acc.legalBusinessName)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground transition-colors group-hover:text-primary">
                        {acc.legalBusinessName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{acc.businessEmail}</p>
                    </div>
                  </Link>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                  {acc.merchantType?.name ?? "—"}
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                  {acc.country?.name ?? "—"}
                </TableCell>
                <TableCell><StatusBadge status={acc.user?.isBanned ? "BANNED" : acc.status} /></TableCell>
                <TableCell className="hidden lg:table-cell">
                  <span className="font-mono text-xs text-muted-foreground">
                    {new Date(acc.createdAt).toLocaleDateString()}
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="ghost" size="sm" className="rounded-full">
                    <Link href={`/merchants/accounts/${acc.id}`}>View</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <TablePagination
        total={result.total}
        page={page}
        totalPages={result.totalPages}
        basePath="/merchants/accounts"
        params={{
          ...(search   ? { search }   : {}),
          ...(status   ? { status }   : {}),
          ...(country  ? { country }  : {}),
          ...(category ? { category } : {}),
          ...(sort ? { sort } : {}),
          ...(dir  ? { dir }  : {}),
        }}
        itemLabel="accounts"
      />
    </div>
  )
}
