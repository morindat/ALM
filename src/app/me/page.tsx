import Link from "next/link";
import {
  Bell,
  BookMarked,
  CalendarClock,
  Clock3,
  ListChecks,
  RotateCw,
  Sparkles,
} from "lucide-react";
import { requireActor } from "@/lib/auth";
import { getProfile, getNotifications } from "@/server/profile";
import { recommendFor } from "@/server/discovery";
import { cancelHoldAction } from "@/actions/holds";
import { renewLoanAction } from "@/actions/circulation";
import { dueLabel, formatDate, formatPaise, initials, ordinal } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/authz";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { BookCover } from "@/components/book-cover";
import { BookCard } from "@/components/book-card";
import { EmptyState, Stat } from "@/components/page-parts";

export default async function ProfilePage() {
  const actor = await requireActor("/me");
  const profile = await getProfile(actor.id);
  if (!profile) {
    return (
      <div className="wrap py-16">
        <EmptyState
          title="Profile not found"
          description="Your member record could not be loaded. Please sign out and back in."
          action={
            <Link href="/catalogue" className="btn-primary btn-small">
              Back to the catalogue
            </Link>
          }
        />
      </div>
    );
  }

  const [recommendations, notifications] = await Promise.all([
    recommendFor(actor.id, 6),
    getNotifications(actor.id, 6),
  ]);

  const overdue = profile.loans.filter((loan) => new Date(loan.due_at).getTime() < Date.now());

  return (
    <div className="wrap py-9">
      <div className="flex flex-col gap-6 border-b border-paper-300 pb-7 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="grid h-16 w-16 place-items-center rounded-2xl bg-ink-900 font-display text-[22px] font-semibold text-paper-50 shadow-card">
            {initials(profile.user.full_name)}
          </span>
          <div>
            <p className="eyebrow">My library</p>
            <h1 className="display mt-1 text-[30px] font-semibold leading-tight text-ink-950 sm:text-[36px]">
              {profile.user.full_name}
            </h1>
            <p className="mt-1 text-[12px] text-ink-900/50">
              {ROLE_LABELS[profile.user.role]}
              {profile.user.department ? ` · ${profile.user.department}` : ""} ·{" "}
              {profile.user.email}
            </p>
            <p className="mt-0.5 text-[10px] text-ink-900/30">
              Member since {formatDate(profile.user.created_at)}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="On loan" value={profile.loans.length} />
          <Stat label="Holds" value={profile.holds.length} />
          <Stat label="Wishlist" value={profile.wishlist.length} />
          <Stat label="Lists" value={profile.lists.length} />
        </div>
      </div>

      {overdue.length > 0 ? (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-clay-500/20 bg-clay-50 px-4 py-3 text-[12px] text-clay-600">
          <CalendarClock className="h-4 w-4" aria-hidden />
          <span>
            <strong>
              {overdue.length} loan{overdue.length === 1 ? "" : "s"} overdue.
            </strong>{" "}
            Return at the circulation desk to stop the fine accruing.
          </span>
        </div>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
        <div className="space-y-10">
          <section>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Current loans</p>
                <h2 className="display mt-1 text-[22px] font-semibold text-ink-950">
                  Books in your hands
                </h2>
              </div>
              <span className="text-[11px] text-ink-900/35">
                Due dates follow your {ROLE_LABELS[profile.user.role].toLowerCase()} policy
              </span>
            </div>

            {profile.loans.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  icon={<BookMarked className="h-5 w-5" />}
                  title="No books out"
                  description="Find something in the catalogue, then borrow it at the circulation desk with your Ashoka ID."
                  action={
                    <Link href="/catalogue" className="btn-primary btn-small">
                      Browse the catalogue
                    </Link>
                  }
                />
              </div>
            ) : (
              <ul className="mt-3 space-y-2">
                {profile.loans.map((loan) => {
                  const due = dueLabel(loan.due_at);
                  return (
                    <li
                      key={loan.id}
                      className="flex items-center gap-3 rounded-xl border border-paper-300 bg-paper-50 p-3"
                    >
                      <div className="w-11 shrink-0">
                        <BookCover title={loan.book_title} coverUrl={loan.cover_url} size="xs" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/books/${loan.book_id}`}
                          className="line-clamp-1 text-[13px] font-semibold text-ink-900 hover:underline"
                        >
                          {loan.book_title}
                        </Link>
                        <p className="mt-0.5 text-[10px] text-ink-900/45">
                          Copy {loan.barcode} · {loan.renewals} renewal{loan.renewals === 1 ? "" : "s"}
                        </p>
                      </div>
                      <span
                        className={`pill ${
                          due.tone === "overdue"
                            ? "border-clay-500/25 bg-clay-50 text-clay-600"
                            : due.tone === "soon"
                              ? "border-brass-500/25 bg-brass-50 text-brass-600"
                              : "border-moss-500/20 bg-moss-50 text-moss-700"
                        }`}
                      >
                        {due.label}
                      </span>
                      <ActionForm action={renewLoanAction} className="inline">
                        <input type="hidden" name="loanId" value={loan.id} />
                        <SubmitButton className="btn-ghost btn-small" pendingLabel="Renewing…">
                          <RotateCw className="h-3 w-3" aria-hidden />
                          Renew
                        </SubmitButton>
                      </ActionForm>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Holds</p>
                <h2 className="display mt-1 text-[22px] font-semibold text-ink-950">
                  The queue, from where you stand
                </h2>
              </div>
              <span className="text-[11px] text-ink-900/35">
                Position is a count, so it can improve without action
              </span>
            </div>

            {profile.holds.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  icon={<Clock3 className="h-5 w-5" />}
                  title="Not waiting for anything"
                  description="When all copies of a title are out, open its record and place a hold to join a fair, first-come queue."
                />
              </div>
            ) : (
              <ul className="mt-3 space-y-2">
                {profile.holds.map((hold) => (
                  <li
                    key={hold.id}
                    className={`flex items-center gap-3 rounded-xl border p-3 ${
                      hold.status === "READY"
                        ? "border-moss-500/25 bg-moss-50/60"
                        : "border-paper-300 bg-paper-50"
                    }`}
                  >
                    <div className="w-11 shrink-0">
                      <BookCover title={hold.book_title} coverUrl={hold.cover_url} size="xs" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/books/${hold.book_id}`}
                        className="line-clamp-1 text-[13px] font-semibold text-ink-900 hover:underline"
                      >
                        {hold.book_title}
                      </Link>
                      <p className="mt-0.5 text-[10px] text-ink-900/45">
                        {hold.status === "READY"
                          ? `Ready to collect · reserved until ${formatDate(hold.expires_at)}`
                          : `${ordinal(hold.position)} of ${hold.queue_length} waiting · joined ${formatDate(hold.placed_at)}`}
                      </p>
                      {hold.status === "READY" && hold.pickup_barcode ? (
                        <p className="mt-1 text-[10px] text-ink-900/55">
                          Pickup barcode{" "}
                          <code className="rounded bg-paper-200 px-1 py-0.5 font-mono text-[10px] font-semibold text-ink-950">
                            {hold.pickup_barcode}
                          </code>
                        </p>
                      ) : null}
                    </div>
                    <span
                      className={`pill ${
                        hold.status === "READY"
                          ? "border-moss-500/25 bg-moss-50 text-moss-700"
                          : "border-brass-500/25 bg-brass-50 text-brass-600"
                      }`}
                    >
                      {hold.status === "READY" ? "Ready" : ordinal(hold.position)}
                    </span>
                    <ActionForm action={cancelHoldAction} className="inline">
                      <input type="hidden" name="holdId" value={hold.id} />
                      <input type="hidden" name="bookId" value={hold.book_id} />
                      <SubmitButton className="btn-ghost btn-small" pendingLabel="Cancelling…">
                        Cancel
                      </SubmitButton>
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden />
                  {recommendations.coldStart ? "A starting point" : "Recommended"}
                </p>
                <h2 className="display mt-1 text-[22px] font-semibold text-ink-950">
                  {recommendations.coldStart
                    ? "Popular while your profile fills out"
                    : "Built from your reading, wishlist and lists"}
                </h2>
              </div>
              <span className="text-[11px] text-ink-900/35">
                Every suggestion carries a reason
              </span>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {recommendations.items.slice(0, 6).map((recommendation) => (
                <BookCard
                  key={recommendation.book.id}
                  book={recommendation.book}
                  reason={recommendation.reason}
                  variant="row"
                />
              ))}
            </div>
          </section>

          <section>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Reading history</p>
                <h2 className="display mt-1 text-[22px] font-semibold text-ink-950">
                  What you have finished
                </h2>
              </div>
              <span className="text-[11px] text-ink-900/35">Visible only to you and librarians</span>
            </div>

            {profile.history.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-paper-300 px-4 py-6 text-center text-[12px] text-ink-900/40">
                Your first returned loan will appear here.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-xl border border-paper-300 bg-paper-50">
                <table className="w-full min-w-[560px] text-left text-[12px]">
                  <thead className="bg-paper-200/60 text-[10px] uppercase tracking-[0.1em] text-ink-900/45">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Book</th>
                      <th className="hidden px-3 py-2 font-semibold sm:table-cell">Issued</th>
                      <th className="px-3 py-2 font-semibold">Returned</th>
                      <th className="px-3 py-2 text-right font-semibold">Fine</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-paper-300/70">
                    {profile.history.map((loan) => (
                      <tr key={loan.id}>
                        <td className="px-3 py-2">
                          <Link href={`/books/${loan.book_id}`} className="font-medium text-ink-900 hover:underline">
                            {loan.book_title}
                          </Link>
                          {loan.rating ? (
                            <span className="ml-1.5 text-[10px] text-brass-600">★ {loan.rating}</span>
                          ) : null}
                        </td>
                        <td className="hidden px-3 py-2 text-ink-900/45 sm:table-cell">
                          {formatDate(loan.issued_at)}
                        </td>
                        <td className="px-3 py-2 text-ink-900/45">{formatDate(loan.returned_at)}</td>
                        <td className={`px-3 py-2 text-right ${loan.fine_paise > 0 ? "text-clay-600" : "text-ink-900/35"}`}>
                          {loan.fine_paise > 0 ? formatPaise(loan.fine_paise) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Wishlist</p>
                <h2 className="display mt-1 text-[22px] font-semibold text-ink-950">
                  Saved for later
                </h2>
              </div>
              <Link href="/catalogue" className="text-[11px] text-ink-900/40 hover:text-ink-900">
                Find more →
              </Link>
            </div>
            {profile.wishlist.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-paper-300 px-4 py-6 text-center text-[12px] text-ink-900/40">
                Books you save appear here, and feed your recommendations.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {profile.wishlist.slice(0, 8).map((book) => (
                  <BookCard key={book.id} book={book} variant="grid" />
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-5">
          <div className="card p-5">
            <p className="eyebrow">Your lists</p>
            {profile.lists.length === 0 ? (
              <p className="mt-2 text-[11px] leading-5 text-ink-900/40">
                You do not own or contribute to a list yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {profile.lists.map((list) => (
                  <li key={list.id}>
                    <Link href={`/lists/${list.id}`} className="group block">
                      <p className="line-clamp-1 text-[12px] font-medium text-ink-900 group-hover:underline">
                        {list.title}
                      </p>
                      <p className="text-[9px] uppercase tracking-[0.1em] text-ink-900/35">
                        {list.my_role?.toLowerCase()} · {list.item_count} items · {list.visibility.toLowerCase()}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/lists/new" className="btn-secondary btn-small mt-4 w-full">
              <ListChecks className="h-3.5 w-3.5" aria-hidden />
              New list
            </Link>
          </div>

          <div className="card p-5">
            <p className="flex items-center gap-1.5 eyebrow">
              <Bell className="h-3.5 w-3.5" aria-hidden />
              Notifications
            </p>
            {notifications.length === 0 ? (
              <p className="mt-2 text-[11px] leading-5 text-ink-900/40">
                Hold and overdue notices will appear here.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {notifications.map((notification) => {
                  const payload = notification.payload as { title?: string; position?: number; loanId?: number };
                  const message =
                    notification.topic === "hold.ready"
                      ? `A copy of “${payload.title ?? "your held book"}” is ready to collect.`
                      : notification.topic === "hold.placed"
                        ? `You joined the queue for “${payload.title ?? "a book"}”${payload.position ? ` at position ${payload.position}` : ""}.`
                        : notification.topic === "loan.overdue"
                          ? "One of your loans is overdue."
                          : notification.topic;
                  return (
                    <li key={notification.id} className="flex gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brass-500" />
                      <div>
                        <p className="text-[11px] leading-5 text-ink-900/65">{message}</p>
                        <p className="text-[9px] text-ink-900/30">{formatDate(notification.created_at)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-paper-300 bg-paper-50 p-5">
            <p className="eyebrow">Privacy</p>
            <p className="mt-2 text-[11px] leading-5 text-ink-900/45">
              Your borrowing history is visible only to you and to librarians acting in an
              administrative capacity. It never appears on a public surface.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
