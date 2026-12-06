import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  CheckCircle2,
  Clock3,
  IndianRupee,
  RotateCw,
  ScanLine,
  Search,
  ShieldCheck,
} from "lucide-react";
import { getActor } from "@/lib/auth";
import { getOpenLoans, getRecentLoans } from "@/server/circulation";
import { getMemberSummary } from "@/server/librarian";
import { getRecentHolds } from "@/server/holds";
import { getAnalytics } from "@/server/analytics";
import { recentAudit } from "@/server/audit";
import { formatDate, formatPaise, relativeTime } from "@/lib/format";
import {
  issueLoanAction,
  renewLoanAction,
  returnLoanAction,
  runExpirySweepAction,
  runOverdueSweepAction,
  settleFinesAction,
} from "@/actions/circulation";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Stat } from "@/components/page-parts";

export default async function CirculationPage({
  searchParams,
}: {
  searchParams: Promise<{ member?: string; finePaid?: string; renewed?: string }>;
}) {
  const actor = await getActor();
  if (!actor || actor.role !== "LIBRARIAN") {
    return (
      <div className="card p-6 text-[13px] text-ink-900/55">
        The circulation console is available to librarians only.{" "}
        <Link href="/login" className="link">
          Sign in
        </Link>
        .
      </div>
    );
  }

  const params = await searchParams;
  const memberQuery = params.member?.trim() ?? "";
  const finePaid = params.finePaid;
  const renewed = params.renewed;
  const [recent, analytics, audit, member, recentHolds] = await Promise.all([
    getRecentLoans(14),
    getAnalytics(30),
    recentAudit(5),
    memberQuery ? getMemberSummary(memberQuery) : Promise.resolve(null),
    getRecentHolds(8),
  ]);
  const memberLoans = member ? await getOpenLoans(member.id) : [];

  return (
    <div className="space-y-7">
      {finePaid ? (
        <div className="flex items-start gap-2 rounded-xl border border-moss-500/20 bg-moss-50 px-4 py-3 text-[12px] text-moss-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Fine payment recorded. The member’s unpaid balance has been updated.</span>
        </div>
      ) : null}
      {renewed ? (
        <div className="flex items-start gap-2 rounded-xl border border-moss-500/20 bg-moss-50 px-4 py-3 text-[12px] text-moss-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Loan renewed. The new due date is visible in the member’s active loans.</span>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Open loans" value={analytics.metrics.open_loans} hint="all members" />
        <Stat label="Live holds" value={analytics.metrics.live_holds} hint="queued or ready" />
        <Stat
          label="Overdue"
          value={analytics.metrics.overdue_open}
          hint={`${analytics.metrics.overdue_rate}% of open loans`}
        />
        <Stat label="Issued (30d)" value={analytics.metrics.loans_issued} hint="this period" />
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <Link
          href="/librarian/catalogue"
          className="surface-muted flex items-start gap-3 px-4 py-3 transition hover:border-brass-500/40 hover:bg-paper-200/60"
        >
          <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-moss-700" aria-hidden />
          <span>
            <span className="block text-[12px] font-semibold text-ink-950">Catalogue authority</span>
            <span className="mt-0.5 block text-[10px] leading-4 text-ink-900/45">
              Edit metadata, merge duplicates, withdraw copies
            </span>
          </span>
        </Link>
        <a
          href="#member-lookup"
          className="surface-muted flex items-start gap-3 px-4 py-3 transition hover:border-brass-500/40 hover:bg-paper-200/60"
        >
          <IndianRupee className="mt-0.5 h-4 w-4 shrink-0 text-brass-600" aria-hidden />
          <span>
            <span className="block text-[12px] font-semibold text-ink-950">Member desk</span>
            <span className="mt-0.5 block text-[10px] leading-4 text-ink-900/45">
              Settle fines and renew loans without leaving the lookup
            </span>
          </span>
        </a>
        <Link
          href="/librarian/reports"
          className="surface-muted flex items-start gap-3 px-4 py-3 transition hover:border-brass-500/40 hover:bg-paper-200/60"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-clay-600" aria-hidden />
          <span>
            <span className="block text-[12px] font-semibold text-ink-950">Reports & audit</span>
            <span className="mt-0.5 block text-[10px] leading-4 text-ink-900/45">
              Circulation trends and every privileged write
            </span>
          </span>
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-moss-100 text-moss-700">
              <ArrowUpFromLine className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <p className="eyebrow">Issue</p>
              <h2 className="display text-[20px] font-semibold text-ink-950">Lend a copy</h2>
            </div>
          </div>
          <p className="mt-2 text-[11px] leading-5 text-ink-900/45">
            Scan the member’s card (or type their email), then the reservation barcode shown on
            their book record. The due date comes from the loan policy for their role.
          </p>
          <ActionForm action={issueLoanAction} className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="member-email" className="label">
                Member email
              </label>
              <input
                id="member-email"
                name="memberEmail"
                type="email"
                required
                placeholder="student@ashoka.edu.in"
                className="input"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="issue-barcode" className="label">
                Copy barcode
              </label>
              <input
                id="issue-barcode"
                name="barcode"
                required
                placeholder="ASH-00002-02"
                className="input font-mono text-[13px]"
                autoComplete="off"
              />
            </div>
            <SubmitButton className="btn-primary w-full sm:col-span-2" pendingLabel="Issuing…">
              <ScanLine className="h-4 w-4" aria-hidden />
              Issue loan
            </SubmitButton>
          </ActionForm>
        </section>

        <section className="card p-5">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-brass-50 text-brass-600">
              <ArrowDownToLine className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <p className="eyebrow">Return</p>
              <h2 className="display text-[20px] font-semibold text-ink-950">Receive a copy</h2>
            </div>
          </div>
          <p className="mt-2 text-[11px] leading-5 text-ink-900/45">
            Scanning a copy that is already returned is idempotent and reports the prior return
            time. If a queue exists, the copy is reserved for its head.
          </p>
          <ActionForm action={returnLoanAction} className="mt-4 space-y-3">
            <div>
              <label htmlFor="return-barcode" className="label">
                Copy barcode
              </label>
              <input
                id="return-barcode"
                name="barcode"
                required
                placeholder="ASH-00002-02"
                className="input font-mono text-[13px]"
                autoComplete="off"
              />
            </div>
            <SubmitButton className="btn-primary w-full" pendingLabel="Receiving…">
              <ScanLine className="h-4 w-4" aria-hidden />
              Receive return
            </SubmitButton>
          </ActionForm>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <section className="card p-5">
          <p className="eyebrow">Background sweeps</p>
          <h2 className="display mt-1 text-[18px] font-semibold text-ink-950">
            Keep the queue and fines honest
          </h2>
          <p className="mt-1.5 text-[11px] leading-5 text-ink-900/45">
            Both sweeps are idempotent. Expiry releases a reservation and promotes the next reader;
            the overdue sweep queues one notice per open overdue loan.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <ActionForm action={runExpirySweepAction} className="inline-block">
              <SubmitButton className="btn-secondary btn-small" pendingLabel="Sweeping…">
                <Clock3 className="h-3.5 w-3.5" aria-hidden />
                Run hold-expiry sweep
              </SubmitButton>
            </ActionForm>
            <ActionForm action={runOverdueSweepAction} className="inline-block">
              <SubmitButton className="btn-secondary btn-small" pendingLabel="Sweeping…">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                Run overdue sweep
              </SubmitButton>
            </ActionForm>
          </div>
        </section>

        <section id="member-lookup" className="card p-5">
          <p className="eyebrow">Member lookup</p>
          <h2 className="display mt-1 text-[18px] font-semibold text-ink-950">
            Check limits and dues
          </h2>
          <form action="/librarian" method="get" className="mt-3 flex items-stretch gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-900/45" aria-hidden />
              <input
                name="member"
                type="email"
                defaultValue={memberQuery}
                placeholder="member@ashoka.edu.in"
                aria-label="Member email"
                className="input py-2 pl-8 text-[12px]"
              />
            </div>
            <button type="submit" className="btn-secondary px-4 py-2 text-[12px]">
              Look up
            </button>
          </form>

          {memberQuery ? (
            member ? (
              <div className="mt-3 rounded-xl border border-paper-300 bg-paper-100/60 p-3 text-[11px]">
                <p className="font-semibold text-ink-950">{member.full_name}</p>
                <p className="mt-0.5 text-ink-900/45">
                  {member.role.toLowerCase()} · {member.email}
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-ink-900/60">
                  <span>
                    <strong className="text-ink-950">{member.active_loans}</strong> open loans
                  </span>
                  <span>
                    <strong className={member.fines_paise > 0 ? "text-clay-600" : "text-ink-950"}>
                      {formatPaise(member.fines_paise)}
                    </strong>{" "}
                    unpaid fines
                  </span>
                  <span className="capitalize">{member.status.toLowerCase()}</span>
                </div>

                {member.fines_paise > 0 ? (
                  <ActionForm action={settleFinesAction} className="mt-3">
                    <input type="hidden" name="memberId" value={member.id} />
                    <input type="hidden" name="memberEmail" value={member.email} />
                    <input type="hidden" name="returnTo" value="/librarian" />
                    <SubmitButton
                      className="btn-secondary btn-small"
                      confirmMessage={`Record payment of ${formatPaise(member.fines_paise)} for ${member.full_name}?`}
                      pendingLabel="Recording…"
                    >
                      <IndianRupee className="h-3.5 w-3.5" aria-hidden />
                      Record fine payment
                    </SubmitButton>
                  </ActionForm>
                ) : null}

                {memberLoans.length > 0 ? (
                  <div className="mt-3 border-t border-paper-300 pt-3">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-900/35">
                      Active loans
                    </p>
                    <ul className="mt-2 space-y-2">
                      {memberLoans.map((loan) => (
                        <li key={loan.id} className="flex flex-wrap items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-ink-900/65">
                            {loan.book_title}
                          </span>
                          <span className="text-[10px] text-ink-900/40">
                            due {formatDate(loan.due_at)}
                          </span>
                          <ActionForm action={renewLoanAction} className="inline">
                            <input type="hidden" name="loanId" value={loan.id} />
                            <input type="hidden" name="memberEmail" value={member.email} />
                            <input type="hidden" name="returnTo" value="/librarian" />
                            <SubmitButton className="btn-ghost btn-small" pendingLabel="Renewing…">
                              <RotateCw className="h-3 w-3" aria-hidden />
                              Renew
                            </SubmitButton>
                          </ActionForm>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-clay-500/20 bg-clay-50 px-3 py-2 text-[11px] text-clay-600">
                No member has that email address.
              </p>
            )
          ) : (
            <p className="mt-3 text-[11px] leading-5 text-ink-900/55">
              A lookup shows unpaid fines and active loans. You can record a fine payment or renew a
              loan directly from here; issue still enforces limits and dues inside the transaction.
            </p>
          )}
        </section>
      </div>

      <section>
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Recent circulation</p>
            <h2 className="display mt-1 text-[20px] font-semibold text-ink-950">
              The last fourteen loan events
            </h2>
          </div>
          <span className="text-[10px] text-ink-900/55">Newest first</span>
        </div>
        <div className="mt-3 space-y-2 sm:hidden">
          {recent.map((loan) => {
            const returned = Boolean(loan.returned_at);
            const overdue = !returned && new Date(loan.due_at).getTime() < Date.now();
            return (
              <article key={loan.id} className="rounded-xl border border-paper-300 bg-paper-50 p-3">
                <p className="line-clamp-2 text-[12px] font-semibold leading-snug text-ink-900">
                  {loan.book_title}
                </p>
                <p className="mt-1 truncate text-[10px] text-ink-900/55">{loan.member_name}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {returned ? (
                    <span className="pill border-moss-500/20 bg-moss-50 text-moss-700">Returned</span>
                  ) : overdue ? (
                    <span className="pill border-clay-500/20 bg-clay-50 text-clay-600">Overdue</span>
                  ) : (
                    <span className="pill border-brass-500/20 bg-brass-50 text-brass-600">On loan</span>
                  )}
                  <span className="text-[10px] text-ink-900/55">due {formatDate(loan.due_at)}</span>
                  <span className="font-mono text-[9px] text-ink-900/45">{loan.barcode}</span>
                </div>
              </article>
            );
          })}
        </div>
        <div className="mt-3 hidden overflow-x-auto rounded-xl border border-paper-300 bg-paper-50 sm:block">
          <table className="w-full min-w-[720px] text-left text-[11px]">
            <thead className="bg-paper-200/60 text-[9px] uppercase tracking-[0.1em] text-ink-900/45">
              <tr>
                <th className="px-3 py-2 font-semibold">Book</th>
                <th className="px-3 py-2 font-semibold">Member</th>
                <th className="hidden px-3 py-2 font-semibold sm:table-cell">Barcode</th>
                <th className="px-3 py-2 font-semibold">Issued</th>
                <th className="px-3 py-2 font-semibold">Due</th>
                <th className="px-3 py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-300/70">
              {recent.map((loan) => {
                const returned = Boolean(loan.returned_at);
                const overdue = !returned && new Date(loan.due_at).getTime() < Date.now();
                return (
                  <tr key={loan.id}>
                    <td className="max-w-[220px] truncate px-3 py-2 font-medium text-ink-900">
                      {loan.book_title}
                    </td>
                    <td className="px-3 py-2 text-ink-900/55">{loan.member_name}</td>
                    <td className="hidden px-3 py-2 font-mono text-[10px] text-ink-900/40 sm:table-cell">
                      {loan.barcode}
                    </td>
                    <td className="px-3 py-2 text-ink-900/45">{formatDate(loan.issued_at)}</td>
                    <td className="px-3 py-2 text-ink-900/45">{formatDate(loan.due_at)}</td>
                    <td className="px-3 py-2">
                      {returned ? (
                        <span className="pill border-moss-500/20 bg-moss-50 text-moss-700">Returned</span>
                      ) : overdue ? (
                        <span className="pill border-clay-500/20 bg-clay-50 text-clay-600">Overdue</span>
                      ) : (
                        <span className="pill border-brass-500/20 bg-brass-50 text-brass-600">On loan</span>
                      )}
                      {loan.fine_paise > 0 ? (
                        <span className="ml-1 text-[9px] text-clay-600">{formatPaise(loan.fine_paise)}</span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <p className="eyebrow">Hold pressure</p>
          <h2 className="display mt-1 text-[18px] font-semibold text-ink-950">
            Titles with the longest queues
          </h2>
          <ul className="mt-3 space-y-2">
            {analytics.pressure.slice(0, 6).map((row) => (
              <li key={row.id} className="flex items-center gap-2 text-[11px]">
                <span className="min-w-0 flex-1 truncate text-ink-900/65">{row.title}</span>
                <span className="shrink-0 whitespace-nowrap text-ink-900/55">{row.available_count} avail.</span>
                <span className="pill shrink-0 border-brass-500/20 bg-brass-50 text-brass-600">
                  {row.holds} holds
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Audit trail</p>
              <h2 className="display mt-1 text-[18px] font-semibold text-ink-950">
                Latest privileged actions
              </h2>
            </div>
            <Link href="/librarian/audit" className="text-[10px] text-ink-900/55 hover:text-ink-900">
              View all →
            </Link>
          </div>
          <ul className="mt-3 space-y-2">
            {audit.map((entry) => (
              <li key={entry.id} className="flex items-start gap-2 text-[10px]">
                <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-moss-600" aria-hidden />
                <div>
                  <p className="font-medium text-ink-900/65">
                    {entry.action.replaceAll("_", " ").toLowerCase()}
                  </p>
                  <p className="text-ink-900/35">
                    {entry.actor_name ?? "system"} · {relativeTime(entry.created_at)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Hold queue activity</p>
            <h2 className="display mt-1 text-[20px] font-semibold text-ink-950">
              Readers waiting or ready for pickup
            </h2>
          </div>
          <span className="text-[10px] text-ink-900/45">Newest first</span>
        </div>
        {recentHolds.length === 0 ? (
          <p className="mt-3 text-[11px] text-ink-900/55">
            No active holds yet. When a reader joins a queue or reserves a copy, it appears here
            immediately.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-paper-300/70">
            {recentHolds.map((hold) => (
              <li key={hold.id} className="flex flex-wrap items-center gap-2 py-2.5 text-[11px]">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink-900">{hold.member_name}</p>
                  <p className="truncate text-[10px] text-ink-900/45">{hold.member_email}</p>
                </div>
                <Link
                  href={`/books/${hold.book_id}`}
                  className="min-w-0 max-w-[260px] truncate text-ink-900/65 hover:text-ink-950"
                >
                  {hold.book_title}
                </Link>
                <span
                  className={`pill shrink-0 ${
                    hold.status === "READY"
                      ? "border-moss-500/20 bg-moss-50 text-moss-700"
                      : "border-brass-500/20 bg-brass-50 text-brass-600"
                  }`}
                >
                  {hold.status === "READY" ? "Ready" : "Queued"}
                </span>
                <span className="shrink-0 text-[10px] text-ink-900/45">
                  #{hold.position} of {hold.queue_length}
                </span>
                {hold.pickup_barcode ? (
                  <code className="shrink-0 rounded bg-paper-200 px-1.5 py-0.5 font-mono text-[9px] text-ink-900/60">
                    {hold.pickup_barcode}
                  </code>
                ) : null}
                <span className="shrink-0 text-[10px] text-ink-900/35">
                  {relativeTime(hold.placed_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-paper-300 bg-paper-50 px-4 py-3 text-[10px] text-ink-900/40">
        <BookOpen className="h-3.5 w-3.5" aria-hidden />
        Demo barcodes follow <code className="rounded bg-paper-200 px-1">ASH-00002-02</code>. An
        available copy can be found from any book record.
      </div>
    </div>
  );
}
