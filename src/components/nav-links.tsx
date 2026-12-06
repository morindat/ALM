"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { UserRole } from "@/lib/authz";

export function NavLinks({ role }: { role: UserRole | null }) {
  const pathname = usePathname();
  const links = [
    { href: "/catalogue", label: "Catalogue" },
    { href: "/lists", label: "Reading lists" },
    ...(role ? [{ href: "/me", label: "My library" }] : []),
    ...(role === "LIBRARIAN" ? [{ href: "/librarian", label: "Librarian console" }] : []),
  ];

  return (
    <nav aria-label="Primary" className="flex items-center gap-1">
      {links.map((link) => {
        const active =
          pathname === link.href ||
          (link.href !== "/" && pathname.startsWith(`${link.href}/`));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition ${
              active
                ? "bg-ink-900 text-paper-50"
                : "text-ink-900/70 hover:bg-paper-200/80 hover:text-ink-900"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
