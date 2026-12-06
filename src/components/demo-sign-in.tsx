"use client";

import { useActionState } from "react";
import { AlertCircle, ArrowRight, KeyRound } from "lucide-react";
import { signInDemoAction } from "@/actions/auth";

const DEMO_ACCOUNTS = [
  {
    email: "student@ashoka.edu.in",
    name: "Aarav Mehta",
    role: "Student",
    detail: "Borrow, hold, build lists",
  },
  {
    email: "professor@ashoka.edu.in",
    name: "Dr. Meera Rao",
    role: "Professor",
    detail: "Authoritative course list",
  },
  {
    email: "researcher@ashoka.edu.in",
    name: "Kabir Shah",
    role: "Researcher",
    detail: "Long loans, private collections",
  },
  {
    email: "staff@ashoka.edu.in",
    name: "Nisha Verma",
    role: "Staff",
    detail: "Staff borrowing rules",
  },
  {
    email: "papaa.morindat_ug2024@ashoka.edu.in",
    name: "Papaa Dennis Morindat",
    role: "Librarian",
    detail: "Issue, renew, edit, merge, fines",
  },
];

export function DemoSignIn({ next }: { next: string }) {
  const [state, formAction] = useActionState(signInDemoAction, { ok: null });

  return (
    <form action={formAction}>
      <input type="hidden" name="next" value={next} />

      <div className="rounded-xl border border-paper-300 bg-paper-100/60 p-3.5">
        <label htmlFor="ashoka-email" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.13em] text-ink-900/55">
          <KeyRound className="h-3.5 w-3.5" aria-hidden />
          Use your Ashoka email
        </label>
        <div className="flex gap-2">
          <input
            id="ashoka-email"
            name="emailInput"
            type="email"
            autoComplete="email"
            placeholder="firstname.lastname_ug2024@ashoka.edu.in"
            aria-describedby="ashoka-email-help"
            className="input min-w-0 flex-1 py-2 text-[12px]"
          />
          <button type="submit" className="btn-primary btn-small shrink-0">
            Continue
          </button>
        </div>
        <p id="ashoka-email-help" className="mt-2 text-[10px] leading-4 text-ink-900/55">
          Any <code className="rounded bg-paper-50 px-1">@ashoka.edu.in</code> address is accepted
          in local demo mode. New addresses start as students; your seeded librarian address keeps
          its role. This is a development shortcut — it is not password verification.
        </p>
      </div>

      <div className="my-4 flex items-center gap-3">
        <span className="h-px flex-1 bg-paper-300" />
        <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-ink-900/50">
          or pick a seeded account
        </span>
        <span className="h-px flex-1 bg-paper-300" />
      </div>

      <div className="space-y-2">
        {DEMO_ACCOUNTS.map((account) => (
          <button
            key={account.email}
            type="submit"
            name="email"
            value={account.email}
            className="group flex w-full items-center gap-3 rounded-xl border border-paper-300 bg-paper-50 px-3.5 py-2.5 text-left transition hover:border-brass-500/50 hover:bg-brass-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-500"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-900 text-[10px] font-bold text-paper-50">
              {account.name
                .replace(/^(Dr\.?|Prof\.?)\s+/i, "")
                .split(" ")
                .map((part) => part[0])
                .slice(0, 2)
                .join("")}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-2">
                <span className="truncate text-[13px] font-semibold text-ink-900">{account.name}</span>
                <span className="shrink-0 rounded-full bg-paper-200 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-ink-900/55">
                  {account.role}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-ink-900/55">{account.detail}</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-900/45 transition group-hover:translate-x-0.5 group-hover:text-ink-900/60" aria-hidden />
          </button>
        ))}
      </div>

      {state.message ? (
        <p role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-clay-500/20 bg-clay-50 px-3 py-2 text-[12px] text-clay-600">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          {state.message}
        </p>
      ) : null}

      <p className="mt-3 text-[10px] leading-4 text-ink-900/50">
        Demo sign-in is a local development aid and is disabled when <code>DEMO_AUTH</code> is not
        set to <code>true</code>. The librarian console is at{" "}
        <code className="rounded bg-paper-200/70 px-1">/librarian</code> — it appears in the top
        navigation after signing in as the librarian.
      </p>
    </form>
  );
}
