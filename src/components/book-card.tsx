import Link from "next/link";
import { ArrowUpRight, Clock3 } from "lucide-react";
import type { BookCard as BookCardType } from "@/server/catalogue";
import { BookCover } from "@/components/book-cover";
import { AvailabilityBadge } from "@/components/availability-badge";

export function BookCard({
  book,
  reason,
  variant = "grid",
}: {
  book: BookCardType;
  reason?: string;
  variant?: "grid" | "row" | "mini";
}) {
  if (variant === "mini") {
    return (
      <Link
        href={`/books/${book.id}`}
        className="group flex items-center gap-3 rounded-xl p-2 transition hover:bg-paper-200/60"
      >
        <div className="w-9 shrink-0">
          <BookCover title={book.title} author={book.authors} coverUrl={book.cover_url} size="xs" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold text-ink-900 group-hover:underline">
            {book.title}
          </p>
          <p className="truncate text-[11px] text-ink-900/50">{book.authors}</p>
        </div>
      </Link>
    );
  }

  if (variant === "row") {
    return (
      <Link
        href={`/books/${book.id}`}
        className="card group flex w-full min-w-0 gap-4 overflow-hidden p-4 transition duration-200 hover:-translate-y-0.5 hover:shadow-lift"
      >
        <div className="w-[74px] shrink-0">
          <BookCover title={book.title} author={book.authors} coverUrl={book.cover_url} size="sm" />
        </div>
        <div className="min-w-0 flex-1 py-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-900/40">
            {book.subjects.slice(0, 2).join(" · ") || "Catalogue"}
          </p>
          <h3 className="display mt-1 line-clamp-2 break-words text-[17px] font-semibold leading-snug text-ink-900 decoration-brass-500/50 underline-offset-4 group-hover:underline">
            {book.title}
          </h3>
          <p className="mt-0.5 truncate pb-0.5 text-[12px] leading-5 text-ink-900/55">{book.authors}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <AvailabilityBadge available={book.available_count} queue={book.queue_length} />
            {book.pub_year ? <span className="text-[11px] text-ink-900/40">{book.pub_year}</span> : null}
          </div>
          {reason ? (
            <p className="mt-2 flex items-start gap-1 text-[11px] leading-snug text-moss-700">
              <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
              {reason}
            </p>
          ) : null}
        </div>
      </Link>
    );
  }

  return (
    <Link href={`/books/${book.id}`} className="group block min-w-0">
      <div className="relative">
        <BookCover title={book.title} author={book.authors} coverUrl={book.cover_url} size="md" />
        <div className="absolute inset-x-0 -bottom-2 flex justify-center opacity-0 transition group-hover:opacity-100">
          <span className="rounded-full bg-ink-900/90 px-2.5 py-1 text-[10px] font-semibold text-paper-50 shadow">
            Open record
          </span>
        </div>
      </div>
      <div className="mt-3">
        <h3 className="display line-clamp-2 break-words text-[15px] font-semibold leading-snug text-ink-900 group-hover:underline group-hover:decoration-brass-500/60 group-hover:underline-offset-4">
          {book.title}
        </h3>
        <p className="mt-0.5 line-clamp-1 pb-0.5 text-[11px] leading-4 text-ink-900/55">{book.authors}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <AvailabilityBadge available={book.available_count} queue={book.queue_length} />
          {book.pub_year ? (
            <span className="text-[10px] text-ink-900/35">{book.pub_year}</span>
          ) : null}
        </div>
        {reason ? (
          <p className="mt-2 flex items-start gap-1 text-[10px] leading-snug text-moss-700">
            <Clock3 className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
            {reason}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
