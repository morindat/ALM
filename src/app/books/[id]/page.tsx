import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BookMarked,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Library,
  Sparkles,
} from "lucide-react";
import { getActor } from "@/lib/auth";
import { getBookDetail, getRelatedBooks } from "@/server/catalogue";
import {
  dueLabel,
  formatDate,
  formatLanguage,
  formatShortDate,
  ordinal,
} from "@/lib/format";
import { VISIBILITY_LABELS } from "@/lib/authz";
import { borrowNowAction, placeHoldAction, cancelHoldAction } from "@/actions/holds";
import { toggleWishlistAction } from "@/actions/library";
import { renewLoanAction } from "@/actions/circulation";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { BookCover } from "@/components/book-cover";
import { BookCard } from "@/components/book-card";
import { AvailabilityBadge } from "@/components/availability-badge";
import { RatingWidget } from "@/components/rating-widget";

export default async function BookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bookId = Number(id);
  if (!Number.isFinite(bookId)) notFound();

  const actor = await getActor();
  const book = await getBookDetail(bookId, actor?.id ?? null);
  if (!book) notFound();
  const related = await getRelatedBooks(bookId, 6);

  const due = book.my_loan ? dueLabel(book.my_loan.due_at) : null;
  const canBorrow = book.available_count > 0;
  const canHold = book.available_count === 0;
  const archived = Boolean(book.archived_at);

  return (
    <div className="wrap py-8">
      <Link
        href="/catalogue"
        className="inline-flex items-center gap-1.5 text-[12px] text-ink-900/45 transition hover:text-ink-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Back to the catalogue
      </Link>

      <div className="mt-6 grid gap-9 lg:grid-cols-[240px_1fr_280px] lg:gap-10">
        <div>
          <BookCover
            title={book.title}
            author={book.authors}
            coverUrl={book.cover_url}
            size="lg"
          />
          <div className="mt-4 space-y-2">
            {actor ? (
              <ActionForm action={toggleWishlistAction}>
                <input type="hidden" name="bookId" value={book.id} />
                <SubmitButton
                  className={`w-full ${book.wishlisted ? "btn-secondary" : "btn-secondary"}`}
                  pendingLabel="Saving…"
                >
                  <BookMarked className="h-4 w-4" aria-hidden />
                  {book.wishlisted ? "Saved to wishlist" : "Add to wishlist"}
                </SubmitButton>
              </ActionForm>
            ) : (
              <Link href="/login" className="btn-secondary w-full">
                <BookMarked className="h-4 w-4" aria-hidden />
                Sign in to save
              </Link>
            )}
            {actor ? (
              <RatingWidget
                bookId={book.id}
                current={book.my_rating}
                average={book.rating_avg}
                count={book.rating_count}
              />
            ) : null}
          </div>
          <div className="mt-5 rounded-xl border border-paper-300 bg-paper-50 p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-900/35">
              Catalogue note
            </p>
            <p className="mt-1.5 text-[11px] leading-5 text-ink-900/50">
              {book.editions.length} edition{book.editions.length === 1 ? "" : "s"} ·{" "}
              {book.copy_count} physical cop{book.copy_count === 1 ? "y" : "ies"} recorded.
              Availability is derived from copy status and reconciled nightly.
            </p>
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {book.subjects.map((subject) => (
              <Link
                key={subject}
                href={`/catalogue?subject=${encodeURIComponent(subject)}`}
                className="pill border-paper-300 bg-paper-50 text-ink-900/55 hover:border-brass-500/40 hover:text-ink-900"
              >
                {subject}
              </Link>
            ))}
            {archived ? (
              <span className="pill border-clay-500/20 bg-clay-50 text-clay-600">Archived</span>
            ) : null}
          </div>

          <h1 className="display mt-3 text-balance text-[32px] font-semibold leading-[1.08] tracking-[-0.02em] text-ink-950 sm:text-[42px]">
            {book.title}
          </h1>
          {book.subtitle ? (
            <p className="display mt-1.5 text-[17px] italic text-ink-900/55">{book.subtitle}</p>
          ) : null}
          <p className="mt-3 text-[14px] text-ink-900/65">{book.authors ?? "Author not recorded"}</p>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ink-900/45">
            {book.pub_year ? (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                {book.pub_year}
              </span>
            ) : null}
            <span>{formatLanguage(book.language)}</span>
            <span className="inline-flex items-center gap-1">
              <Library className="h-3.5 w-3.5" aria-hidden />
              {book.editions.length} edition{book.editions.length === 1 ? "" : "s"}
            </span>
            {book.rating_avg != null ? (
              <span>
                {book.rating_avg.toFixed(1)} average rating · {book.rating_count} rating
                {book.rating_count === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>

          <section className="mt-6 rounded-2xl border border-paper-300 bg-paper-50 p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Availability</p>
                <p className="display mt-1 text-[28px] font-semibold leading-none text-ink-950">
                  {book.available_count} of {book.copy_count}
                  <span className="ml-2 text-[13px] font-normal text-ink-900/45">copies on the shelf</span>
                </p>
                <p className="mt-2 text-[12px] text-ink-900/55">
                  {book.queue_length > 0
                    ? `${book.queue_length} ${book.queue_length === 1 ? "person is" : "people are"} waiting for this title.`
                    : "No one is waiting for this title."}
                </p>
              </div>
              <AvailabilityBadge available={book.available_count} queue={book.queue_length} />
            </div>

            <div className="mt-5 border-t border-paper-300 pt-4">
              {archived ? (
                <div className="rounded-xl bg-paper-200/60 px-4 py-3 text-[13px] text-ink-900/60">
                  This work has been withdrawn from the active catalogue. Its history is preserved
                  for existing loans and lists.
                </div>
              ) : book.my_hold ? (
                <div>
                  {book.my_hold.status === "READY" ? (
                    <p className="flex items-center gap-2 text-[14px] font-semibold text-moss-700">
                      <CheckCircle2 className="h-4 w-4" aria-hidden />
                      A copy is ready for you
                    </p>
                  ) : (
                    <p className="flex items-center gap-2 text-[14px] font-semibold text-ink-950">
                      <Clock3 className="h-4 w-4 text-brass-600" aria-hidden />
                      You are {ordinal(book.my_hold.position)} of {book.my_hold.queue_length} waiting
                    </p>
                  )}
                  <p className="mt-1 text-[12px] leading-5 text-ink-900/55">
                    {book.my_hold.status === "READY"
                      ? `Collect it at the circulation desk by ${formatDate(book.my_hold.expires_at)}. The reservation is released if it is not collected.`
                      : `We will email you when a copy is reserved. Your place is based on when you joined the queue, and improves if someone ahead cancels.`}
                  </p>
                  {book.my_hold.status === "READY" ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-moss-500/25 bg-moss-50 px-3 py-2">
                      <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-moss-700/70">
                        Pickup barcode
                      </span>
                      <code className="rounded bg-paper-50 px-2 py-1 font-mono text-[13px] font-semibold text-ink-950">
                        {book.my_hold.pickup_barcode ?? "Ask the circulation desk"}
                      </code>
                    </div>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ActionForm action={cancelHoldAction} className="inline-block">
                      <input type="hidden" name="holdId" value={book.my_hold.id} />
                      <input type="hidden" name="bookId" value={book.id} />
                      <SubmitButton className="btn-secondary btn-small" pendingLabel="Cancelling…">
                        Cancel hold
                      </SubmitButton>
                    </ActionForm>
                    <Link href="/me" className="text-[11px] text-ink-900/45 hover:text-ink-900">
                      See all my holds →
                    </Link>
                  </div>
                </div>
              ) : book.my_loan ? (
                <div>
                  <p className="flex items-center gap-2 text-[14px] font-semibold text-ink-950">
                    <BookMarked className="h-4 w-4 text-moss-600" aria-hidden />
                    On loan to you
                  </p>
                  <p className="mt-1 text-[12px] text-ink-900/55">
                    Copy {book.my_loan.barcode} · {due?.label ?? ""} ·{" "}
                    {book.my_loan.renewals} renewal{book.my_loan.renewals === 1 ? "" : "s"} used
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ActionForm action={renewLoanAction} className="inline-block">
                      <input type="hidden" name="loanId" value={book.my_loan.id} />
                      <SubmitButton className="btn-secondary btn-small" pendingLabel="Renewing…">
                        Renew loan
                      </SubmitButton>
                    </ActionForm>
                    <span className="text-[11px] text-ink-900/40">
                      Renewal is refused if someone is waiting.
                    </span>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[14px] font-semibold text-ink-950">
                        {canBorrow ? "Borrow it now, or join the queue" : "Join the hold queue"}
                      </p>
                      <p className="mt-1 max-w-xl text-[12px] leading-5 text-ink-900/55">
                        {canBorrow
                          ? "Reserve a shelf copy now and take its barcode to the circulation desk. If you only want to wait for a copy to return, place a hold instead."
                          : "Every copy is currently out or already queued. A hold gives you a stable place in line; we email you when a copy is reserved for 72 hours."}
                      </p>
                    </div>
                    <span className="pill border-paper-300 bg-paper-100 text-ink-900/45">
                      {book.available_count} available · {book.queue_length} waiting
                    </span>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div
                      className={`rounded-xl border p-3.5 ${
                        canBorrow
                          ? "border-moss-500/25 bg-moss-50/50"
                          : "border-paper-300 bg-paper-100/50"
                      }`}
                    >
                      <p className="flex items-center gap-2 text-[13px] font-semibold text-ink-950">
                        <BookMarked className="h-4 w-4 text-moss-700" aria-hidden />
                        Borrow a copy
                      </p>
                      <p className="mt-1 text-[11px] leading-5 text-ink-900/50">
                        {canBorrow
                          ? "Reserve one available copy and get a pickup barcode for the desk."
                          : book.queue_length > 0
                            ? "The queue has priority. Join the hold queue instead."
                            : "No copy is on the shelf right now."}
                      </p>
                      {actor ? (
                        canBorrow ? (
                          <ActionForm action={borrowNowAction} className="mt-3">
                            <input type="hidden" name="bookId" value={book.id} />
                            <SubmitButton
                              className="btn-primary btn-small w-full"
                              pendingLabel="Reserving…"
                            >
                              Reserve a copy
                            </SubmitButton>
                          </ActionForm>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="btn-secondary btn-small mt-3 w-full cursor-not-allowed opacity-55"
                          >
                            Borrow unavailable
                          </button>
                        )
                      ) : (
                        <Link href="/login" className="btn-secondary btn-small mt-3 w-full">
                          Sign in to borrow
                        </Link>
                      )}
                    </div>

                    <div
                      className={`rounded-xl border p-3.5 ${
                        canHold
                          ? "border-brass-500/25 bg-brass-50/40"
                          : "border-paper-300 bg-paper-100/50"
                      }`}
                    >
                      <p className="flex items-center gap-2 text-[13px] font-semibold text-ink-950">
                        <Clock3 className="h-4 w-4 text-brass-600" aria-hidden />
                        Join the hold queue
                      </p>
                      <p className="mt-1 text-[11px] leading-5 text-ink-900/50">
                        {canHold
                          ? "Wait in line. When a copy is returned, the first reader gets it reserved for 72 hours."
                          : "A copy is available and nobody is waiting — borrow it instead."}
                      </p>
                      {actor ? (
                        canHold ? (
                          <ActionForm action={placeHoldAction} className="mt-3">
                            <input type="hidden" name="bookId" value={book.id} />
                            <SubmitButton
                              className="btn-primary btn-small w-full"
                              pendingLabel="Joining queue…"
                            >
                              Place hold
                            </SubmitButton>
                          </ActionForm>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="btn-secondary btn-small mt-3 w-full cursor-not-allowed opacity-55"
                          >
                            Hold not needed
                          </button>
                        )
                      ) : (
                        <Link href="/login" className="btn-secondary btn-small mt-3 w-full">
                          Sign in to place a hold
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="mt-8">
            <div className="flex items-end justify-between">
              <h2 className="display text-[22px] font-semibold text-ink-950">Editions</h2>
              <span className="text-[11px] text-ink-900/35">
                A citation names an edition; a loan attaches to a copy.
              </span>
            </div>
            <div className="mt-3 overflow-x-auto rounded-xl border border-paper-300 bg-paper-50">
              <table className="w-full min-w-[560px] text-left text-[12px]">
                <thead className="bg-paper-200/60 text-[10px] uppercase tracking-[0.12em] text-ink-900/45">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Edition</th>
                    <th className="px-3 py-2 font-semibold">ISBN</th>
                    <th className="px-3 py-2 font-semibold">Publisher</th>
                    <th className="px-3 py-2 text-right font-semibold">Copies</th>
                    <th className="px-3 py-2 text-right font-semibold">Available</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-300/70">
                  {book.editions.map((edition) => (
                    <tr key={edition.id}>
                      <td className="px-3 py-2.5">
                        <span className="font-medium capitalize text-ink-900">{edition.format}</span>
                        {edition.year ? <span className="text-ink-900/40"> · {edition.year}</span> : null}
                        {edition.pages ? (
                          <span className="text-ink-900/35"> · {edition.pages} pp.</span>
                        ) : null}
                        {edition.edition_statement ? (
                          <span className="block text-[10px] text-ink-900/35">
                            {edition.edition_statement}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-ink-900/55">
                        {edition.isbn13 ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-ink-900/55">{edition.publisher ?? "—"}</td>
                      <td className="px-3 py-2.5 text-right text-ink-900/55">{edition.copies}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span
                          className={
                            edition.available > 0
                              ? "font-semibold text-moss-700"
                              : "font-semibold text-clay-600"
                          }
                        >
                          {edition.available}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <div className="card p-5">
            <p className="eyebrow">In these lists</p>
            {book.lists.length > 0 ? (
              <ul className="mt-3 space-y-3">
                {book.lists.map((list) => (
                  <li key={list.id}>
                    <Link
                      href={`/lists/${list.id}`}
                      className="group block rounded-lg p-1 transition hover:bg-paper-200/60"
                    >
                      <p className="text-[13px] font-medium text-ink-900 group-hover:underline">
                        {list.title}
                      </p>
                      <p className="text-[10px] uppercase tracking-[0.1em] text-ink-900/35">
                        {list.list_kind.toLowerCase()} · {VISIBILITY_LABELS[list.visibility]} ·{" "}
                        {list.items} item{list.items === 1 ? "" : "s"}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[12px] leading-5 text-ink-900/45">
                No visible list contains this title yet. Add it to one from the list editor.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-brass-500/20 bg-brass-50/60 p-5">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-brass-600">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              How it works
            </p>
            <p className="mt-2 text-[12px] leading-5 text-ink-900/60">
              Availability is a count of copies in the <strong>available</strong> state. A copy
              reserved for a queue head is neither available nor on loan — which is why the numbers
              can differ from “copies minus loans”.
            </p>
          </div>

          {book.my_loan ? (
            <div className="rounded-xl border border-moss-500/20 bg-moss-50 p-4 text-[12px] leading-5 text-moss-700">
              <p className="font-semibold">{due?.label}</p>
              <p className="mt-1 text-moss-700/75">
                Return by {formatShortDate(book.my_loan.due_at)} to avoid a fine.
              </p>
            </div>
          ) : null}
        </aside>
      </div>

      {related.length > 0 ? (
        <section className="mt-14 border-t border-paper-300 pt-8">
          <div className="flex items-end justify-between">
            <div>
              <p className="eyebrow">Nearby on the shelf</p>
              <h2 className="display mt-1 text-[24px] font-semibold text-ink-950">
                More like this
              </h2>
            </div>
            <span className="text-[11px] text-ink-900/35">Shared subjects or authors</span>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {related.map((item) => (
              <BookCard key={item.id} book={item} variant="grid" />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
