"use client"

import Link from "next/link"
import {
  ClerkLoading,
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/nextjs"

import { CircleUser, MapPin } from "lucide-react"

import { CityPicker } from "@/components/layout/CityPicker"
import { ThemeToggle } from "@/components/themes/ThemeToggle"
import { Button } from "@/components/ui/button"
import { Logo } from "./Logo"
import { MobileNav } from "./MobileNav"
import { useAfterAuthUrl } from "./useAfterAuthUrl"
import { NavLinks } from "./NavLinks"

/*
 * A Client Component, like the merchant dashboard's Navbar, and for a concrete
 * reason: Clerk's <Show> has two versions. Rendered from a Server Component it
 * calls `await auth()`, which reads the request headers and turns EVERY page
 * using this navbar dynamic. Rendered from a Client Component it reads the
 * session in the browser, and pages stay static. "use client" here is what
 * lets Clerk's components sit in the navbar directly, with no wrapper.
 *
 * Clerk has no built-in skeleton. <ClerkLoading> is its slot for your own
 * placeholder, which stops the bar changing width when the buttons appear.
 */
export function Navbar() {
  const afterAuth = useAfterAuthUrl()

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/80 backdrop-blur-md">
      <nav aria-label="Main" className="shell flex h-nav items-center gap-4">
        <Link
          href="/"
          aria-label="DailyBread home"
          className="shrink-0 rounded-sm transition-opacity hover:opacity-80"
        >
          <Logo />
        </Link>

        {/* The market being browsed, changeable from anywhere. It sits in the
            GLOBAL bar rather than the market bar on purpose: from `/city` or
            `/about` there is no market bar, and "which city am I in" is the
            question that decides everything below it. */}
        <CityPicker />

        <div className="hidden flex-1 justify-center md:flex">
          <NavLinks />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
          <ThemeToggle className="max-md:hidden" />

          <ClerkLoading>
            <div className="h-10 w-24 rounded-full shimmer sm:w-52" />
          </ClerkLoading>

          <Show when="signed-out">
          {/* Where signing in lands. Inside a market, back to the same page —
              signing in there is about THAT city, and the market's own default
              address will apply the moment they return. Anywhere else
              (`/`, `/city`, `/about`), `/continue`, which resolves their
              default city. The in-page auth walls (saving an address) keep
              Clerk's own `redirect_url` and come back to the task. */}
            <SignInButton forceRedirectUrl={afterAuth}>
              <Button variant="brand" className="h-10 rounded-full px-4 max-md:hidden">
                Sign in
              </Button>
            </SignInButton>
            <SignUpButton forceRedirectUrl={afterAuth}>
              <Button className="h-10 rounded-full px-5 max-sm:hidden">Get Started</Button>
            </SignUpButton>
          </Show>

          <Show when="signed-in">
            {/* Clerk's own menu, with OUR destinations added to it.
                `<UserButton.Link>` is the supported way to put an app route in
                that dropdown — before this, `/account` existed and could only
                be reached by typing the URL, which is the same as not existing.
                The built-in "Manage account" (Clerk's profile modal) stays; it
                answers a different question — email, password, devices — while
                ours answers "where does my food go". */}
            <UserButton>
              <UserButton.MenuItems>
                <UserButton.Link
                  label="Your account"
                  labelIcon={<CircleUser className="size-4" />}
                  href="/account"
                />
                <UserButton.Link
                  label="Delivery addresses"
                  labelIcon={<MapPin className="size-4" />}
                  href="/account/addresses"
                />
              </UserButton.MenuItems>
            </UserButton>
          </Show>

          <MobileNav />
        </div>
      </nav>
    </header>
  )
}
