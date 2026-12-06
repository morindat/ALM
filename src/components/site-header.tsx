import Link from "next/link";
import { LogOut, Search } from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { initials } from "@/lib/format";
import type { UserRole } from "@/lib/authz";
import { NavLinks } from "@/components/nav-links";
import { ThemeToggle } from "@/components/theme-toggle";

interface HeaderUser {
  name: string;
  email: string;
  role: UserRole;
}

export function SiteHeader({ user }: { user: HeaderUser | null }) {
  return (
    <header className="sticky top-0 z-40 border-b border-paper-300/80 bg-paper-100/90 backdrop-blur-md">
      <div className="wrap flex h-16 items-center gap-3 sm:gap-4">
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-2.5"
          aria-label="Ashoka Library home"
        >
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink-900 font-display text-[20px] leading-none text-paper-50 shadow-sm transition group-hover:bg-ink-800"
            aria-hidden
          >
            A
          </span>
          <span className="min-w-0 leading-none">
            <span className="display block whitespace-nowrap text-[18px] font-semibold leading-tight text-ink-900 sm:text-[19px]">
              Ashoka Library
            </span>
            <span className="mt-1 block whitespace-nowrap text-[8px] font-semibold uppercase leading-none tracking-[0.18em] text-ink-900/45 sm:text-[9px]">
              Ashoka University
            </span>
          </span>
        </Link>

        <div className="hidden min-w-0 flex-1 items-center justify-center xl:flex">
          <NavLinks role={user?.role ?? null} />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 lg:ml-0">
          <form
            action="/catalogue"
            method="get"
            className="relative hidden w-56 shrink-0 xl:block xl:w-72 2xl:w-80"
            role="search"
          >
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-900/35"
            />
            <input
              type="search"
              name="q"
              placeholder="Search title, author, subject…"
              aria-label="Search the catalogue"
              className="w-full rounded-full border border-paper-300 bg-paper-50/80 py-2 pl-9 pr-3 text-[13px] text-ink-900 placeholder:text-ink-900/35 focus:border-brass-500 focus:outline-none focus:ring-2 focus:ring-brass-500/20"
            />
          </form>
          <ThemeToggle />
          {user ? (
            <>
              <Link
                href="/me"
                className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition hover:bg-paper-200/70 sm:pr-3"
                title={`${user.name} · ${user.role.toLowerCase()}`}
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-moss-100 text-[11px] font-bold text-moss-700 ring-1 ring-moss-500/20">
                  {initials(user.name)}
                </span>
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block max-w-[160px] truncate text-[12px] font-semibold text-ink-900 lg:max-w-[200px]">
                    {user.name.replace(/^(Dr\.?|Prof\.?)\s+/i, "")}
                  </span>
                  <span className="block text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-900/60">
                    {user.role.toLowerCase()}
                  </span>
                </span>
              </Link>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="grid h-8 w-8 place-items-center rounded-full text-ink-900/45 transition hover:bg-paper-200 hover:text-ink-900"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </>
          ) : (
            <Link href="/login" className="btn-primary btn-small">
              Sign in
            </Link>
          )}
        </div>
      </div>

      <div className="wrap space-y-2.5 pb-3 xl:hidden">
        <form action="/catalogue" method="get" className="relative" role="search">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-900/35"
          />
          <input
            type="search"
            name="q"
            placeholder="Search the catalogue…"
            aria-label="Search the catalogue"
            className="w-full rounded-full border border-paper-300 bg-paper-50/80 py-2 pl-9 pr-3 text-[13px] text-ink-900 placeholder:text-ink-900/35 focus:border-brass-500 focus:outline-none focus:ring-2 focus:ring-brass-500/20"
          />
        </form>
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
          <NavLinks role={user?.role ?? null} />
        </div>
      </div>
    </header>
  );
}
