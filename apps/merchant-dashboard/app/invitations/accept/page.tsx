import { AcceptInvitation } from "@/components/team/AcceptInvitation"

/*
 * /invitations/accept?token=…: the page the invitation email links to. The
 * middleware sends a signed-out visitor to sign-in and back here. The token is
 * only handed to the client component, which asks the Go backend what it offers
 * and, on a click, accepts it: the backend checks the signed-in login's
 * verified email against the invitation.
 */
export default async function AcceptInvitationPage({
  searchParams,
}: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <AcceptInvitation token={token ?? ""} />
    </div>
  )
}
