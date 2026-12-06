import Link from "next/link";
import { BookMarked, Lock, Globe2, Building2 } from "lucide-react";
import type { ListSummary } from "@/server/lists";
import { LIST_KIND_LABELS, VISIBILITY_LABELS } from "@/lib/authz";
import { formatShortDate } from "@/lib/format";
import { BookCover } from "@/components/book-cover";

function VisibilityIcon({ visibility }: { visibility: ListSummary["visibility"] }) {
  const className = "h-3 w-3";
  if (visibility === "PRIVATE") return <Lock className={className} aria-hidden />;
  if (visibility === "PUBLIC") return <Globe2 className={className} aria-hidden />;
  if (visibility === "INSTITUTION") return <Building2 className={className} aria-hidden />;
  return <BookMarked className={className} aria-hidden />;
}

export function ListCard({ list, showRole = false }: { list: ListSummary; showRole?: boolean }) {
  return (
    <Link
      href={`/lists/${list.id}`}
      className="card group flex min-h-[220px] flex-col p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lift"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="pill border-ink-900/10 bg-paper-200/80 text-ink-900/60">
          {LIST_KIND_LABELS[list.list_kind]}
        </span>
        <span className="pill border-ink-900/10 bg-transparent text-ink-900/45">
          <VisibilityIcon visibility={list.visibility} />
          {VISIBILITY_LABELS[list.visibility]}
        </span>
        {showRole && list.my_role ? (
          <span className="pill border-moss-500/20 bg-moss-50 text-moss-700">{list.my_role}</span>
        ) : null}
      </div>

      <h3 className="display mt-3 line-clamp-2 text-[19px] font-semibold leading-snug text-ink-950 decoration-brass-500/50 underline-offset-4 group-hover:underline">
        {list.title}
      </h3>
      <p className="mt-1.5 line-clamp-2 text-[12px] leading-5 text-ink-900/50">
        {list.description ?? "A reading list on the Ashoka Library catalogue."}
      </p>

      <div className="mt-auto flex items-end justify-between gap-3 pt-4">
        <div className="flex -space-x-3">
          {list.previews && list.previews.length > 0 ? (
            list.previews.slice(0, 3).map((cover, index) =>
              cover ? (
                <div key={`${cover}-${index}`} className="w-8 overflow-hidden rounded-sm ring-2 ring-paper-50">
                  <BookCover title={list.title} coverUrl={cover} size="xs" />
                </div>
              ) : (
                <div
                  key={`empty-${index}`}
                  className="grid h-12 w-8 place-items-center rounded-sm bg-paper-200 ring-2 ring-paper-50"
                >
                  <BookMarked className="h-3 w-3 text-ink-900/25" aria-hidden />
                </div>
              ),
            )
          ) : (
            <div className="grid h-12 w-8 place-items-center rounded-sm bg-paper-200 ring-2 ring-paper-50">
              <BookMarked className="h-3 w-3 text-ink-900/25" aria-hidden />
            </div>
          )}
        </div>
        <div className="text-right text-[10px] leading-4 text-ink-900/40">
          <p>
            {list.item_count} item{list.item_count === 1 ? "" : "s"}
            {list.collaborator_count > 0 ? ` · ${list.collaborator_count} collaborator${list.collaborator_count === 1 ? "" : "s"}` : ""}
          </p>
          <p>Updated {formatShortDate(list.updated_at)}</p>
          <p className="mt-1 font-medium text-ink-900/55">by {list.owner_name}</p>
        </div>
      </div>
    </Link>
  );
}
