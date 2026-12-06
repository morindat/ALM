"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookCopy, History, ScanLine } from "lucide-react";

const LINKS = [
  { href: "/librarian", label: "Circulation", icon: ScanLine },
  { href: "/librarian/catalogue", label: "Catalogue", icon: BookCopy },
  { href: "/librarian/reports", label: "Reports", icon: BarChart3 },
  { href: "/librarian/audit", label: "Audit trail", icon: History },
];

export function LibrarianNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Librarian console"
      className="grid w-full grid-cols-2 gap-1.5 lg:flex lg:flex-col"
    >
      {LINKS.map((link) => {
        const active =
          pathname === link.href ||
          (link.href !== "/librarian" && pathname.startsWith(`${link.href}/`));
        const Icon = link.icon;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-[12px] font-medium transition lg:justify-start ${
              active
                ? "bg-ink-900 text-paper-50"
                : "text-ink-900/70 hover:bg-paper-200/80 hover:text-ink-900"
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
