import Link from "next/link"
import { Users } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/shared/EmptyState"
import { TablePagination } from "@/components/shared/TablePagination"
import { customerName, customerTitle } from "@/lib/customers"
import type { CustomerList } from "@/types"
import { CustomerStatusBadge } from "./CustomerStatusBadge"

export function CustomersTable({ result, params }: { result: CustomerList; params: Record<string, string> }) {
  if (result.customers.length === 0) {
    const filtered = Object.keys(params).length > 0
    return (
      <EmptyState
        icon={Users}
        title={filtered ? "No customers match" : "No customers here yet"}
        description={filtered
          ? "Try another name, email or filter. Someone outside your area is found with the exact email or phone above."
          : "Customers appear here once they choose a market, or save a delivery address, in the area you cover."}
      />
    )
  }
  return (
    <div className="admin-card overflow-hidden p-0">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/30 hover:bg-muted/30">
              <TableHead className="text-xs uppercase tracking-wide">Customer</TableHead>
              <TableHead className="hidden text-xs uppercase tracking-wide md:table-cell">Phone</TableHead>
              <TableHead className="text-xs uppercase tracking-wide">Status</TableHead>
              <TableHead className="hidden text-xs uppercase tracking-wide lg:table-cell">Joined</TableHead>
              <TableHead className="text-right text-xs uppercase tracking-wide">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.customers.map((c) => (
              <TableRow key={c.id} className="hover:bg-muted/10">
                <TableCell>
                  <Link href={`/customers/${c.id}`} className="group block min-w-0">
                    <p className="truncate font-medium text-foreground transition-colors group-hover:text-primary">
                      {customerTitle(c)}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.email ?? "Details erased"}
                      {!c.nameComplete && customerName(c) && " · name incomplete"}
                    </p>
                  </Link>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{c.phone ?? "—"}</TableCell>
                <TableCell><CustomerStatusBadge status={c.status} /></TableCell>
                <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                  {new Date(c.createdAt).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="ghost" size="sm" className="rounded-full">
                    <Link href={`/customers/${c.id}`}>View</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <TablePagination total={result.total} page={result.page} totalPages={result.totalPages}
        basePath="/customers" params={params} itemLabel="customers" />
    </div>
  )
}
