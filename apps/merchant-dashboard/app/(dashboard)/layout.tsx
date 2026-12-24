import { cookies } from 'next/headers'
import { Sidebar } from '@/components/dashboard/sidebar/Sidebar'
import { SidebarInset, SidebarStateProvider } from '@/components/dashboard/sidebar/SidebarState'
import { SIDEBAR_COOKIE } from '@/components/dashboard/sidebar/sidebar-cookie'
import { Navbar } from '@/components/dashboard/navbar/Navbar'
import { DashboardFooter } from '@/components/dashboard/layout'
import { SetupBanner } from '@/components/dashboard/layout/SetupBanner'
import { MerchantNavProvider } from '@/components/dashboard/MerchantNavContext'
import { getMerchantSession, isSellingReady } from '@/lib/merchant/guards'
import { canUse } from '@/lib/merchant/access'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Resolved once here (React-cached, shared with the per-route guards) so the
  // client sidebar can reflect the setup / operational split. Route-level
  // access is enforced by the page/group guards, not by this layout.
  const session = await getMerchantSession()
  // Read here so the server renders the tree the client hydrates — a
  // collapsed rail must not flash expanded, and must not shift Radix ids
  // (bug class #12). The dashboard is already per-request (the session).
  const sidebarCollapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === 'true'

  return (
    <MerchantNavProvider
      sellingReady={isSellingReady(session)}
      identity={{
        businessName: session?.merchantAccount?.legalBusinessName ?? null,
        email       : session?.merchantUser.email ?? null,
      }}
      // A session with no membership gives no permission (never "everything").
      permissions={session?.membership?.permissions ?? null}
    >
      <SidebarStateProvider initialCollapsed={sidebarCollapsed}>
        <div className="min-h-screen bg-background">
          <Sidebar />

          <SidebarInset>
            <Navbar />

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
              {/* A merchant may work in the authoring area (menu) before it can
                  sell, so the outstanding-setup reminder belongs here, above
                  every dashboard page — not only on /setup. */}
              {session?.setupStatus && (
                <SetupBanner status={session.setupStatus} canManageFinance={canUse(session.membership, "finance.manage")} />
              )}
              {children}
            </main>

            <DashboardFooter />
          </SidebarInset>
        </div>
      </SidebarStateProvider>
    </MerchantNavProvider>
  )
}
