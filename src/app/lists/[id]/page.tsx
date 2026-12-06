import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookMarked,
  Building2,
  Globe2,
  Lock,
  Pencil,
  Trash2,
  Users,
} from "lucide-react";
import { getActor } from "@/lib/auth";
import { getListDetail } from "@/server/lists";
import {
  LIST_KIND_LABELS,
  VISIBILITY_LABELS,
} from "@/lib/authz";
import { formatDate, initials, relativeTime } from "@/lib/format";
import {
  moveListItemAction,
  removeListItemAction,
} from "@/actions/lists";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { CopyLinkButton } from "@/components/copy-link-button";
import { BookCover } from "@/components/book-cover";
import { AvailabilityBadge } from "@/components/availability-badge";
import { EmptyState } from "@/components/page-parts";

function VisibilityIcon({ visibility }: { visibility: keyof typeof VISIBILITY_LABELS }) {
  const className = "h-3.5 w-3.5";
  if (visibility === "PRIVATE") return <Lock className={className} aria-hidden />;
  if (visibility === "PUBLIC") return <Globe2 className={className} aria-hidden />;
  if (visibility === "INSTITUTION") return <Building2 className={className} aria-hidden />;
  return <BookMarked className={className} aria-hidden />;
}

export default async function ListDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listId = Number(id);
  if (!Number.isFinite(listId)) notFound();

  const actor = await getActor();
  const list = await getListDetail(listId, actor);
  if (!list) notFound();

  return (
    <div className="wrap py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/lists"
          className="inline-flex items-center gap-1.5 text-[12px] text-ink-900/45 hover:text-ink-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          All reading lists
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {list.visibility !== "PRIVATE" ? <CopyLinkButton /> : null}
          {list.access.canEdit ? (
            <Link href={`/lists/${list.id}/edit`} className="btn-primary btn-small">
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              Edit list
            </Link>
          ) : null}
        </div>
      </div>

      <header className="ink-panel relative mt-5 overflow-hidden rounded-[24px] border border-paper-300 bg-ink-900 px-6 py-7 text-paper-50 shadow-card sm:px-8">
        {list.items.length > 0 ? (
          <div
            aria-hidden
            className="pointer-events-none absolute right-8 top-1/2 hidden h-48 w-48 -translate-y-1/2 xl:block"
          >
            {list.items.slice(0, 3).map((item, index) => (
              <div
                key={item.id}
                className="absolute w-[70px] overflow-hidden rounded-md shadow-2xl ring-1 ring-paper-50/10"
                style={{
                  right: `${index * 32}px`,
                  top: `${16 + index * 14}px`,
                  transform: `rotate(${index === 0 ? -7 : index === 1 ? 3 : 10}deg)`,
                }}
              >
                <BookCover
                  title={item.title}
                  author={item.authors}
                  coverUrl={item.cover_url}
                  size="sm"
                />
              </div>
            ))}
          </div>
        ) : null}

        <div className="relative z-10 max-w-3xl">
          <div className="flex flex-wrap items-center gap-1.5">
          <span className="pill border-paper-50/20 bg-paper-50/10 text-paper-100/80">
            {LIST_KIND_LABELS[list.list_kind]}
          </span>
          <span className="pill border-paper-50/20 bg-transparent text-paper-100/60">
            <VisibilityIcon visibility={list.visibility} />
            {VISIBILITY_LABELS[list.visibility]}
          </span>
          {list.is_authoritative ? (
            <span className="pill border-brass-400/30 bg-brass-400/15 text-brass-400">
              Authoritative course list
            </span>
          ) : null}
          {list.access.role !== "READER" && list.access.role !== "NONE" ? (
            <span className="pill border-moss-500/30 bg-moss-500/15 text-moss-100">
              You are {list.access.role.toLowerCase()}
            </span>
          ) : null}
        </div>

        <h1 className="display mt-4 max-w-3xl text-balance text-[32px] font-semibold leading-[1.08] sm:text-[42px]">
          {list.title}
        </h1>
        {list.description ? (
          <p className="mt-3 max-w-2xl text-[13px] leading-6 text-paper-200/60">{list.description}</p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-paper-200/50">
          <span>
            by <strong className="font-semibold text-paper-100/80">{list.owner_name}</strong>
          </span>
          <span>
            {list.items.length} book{list.items.length === 1 ? "" : "s"}
          </span>
          <span>Updated {relativeTime(list.updated_at)}</span>
          {list.course_code ? (
            <span className="rounded-full bg-paper-50/10 px-2 py-0.5 font-mono text-[10px] text-paper-100/70">
              {list.course_code}
              {list.term ? ` · ${list.term}` : ""}
            </span>
          ) : null}
        </div>
        </div>
      </header>

      <div className="mt-7 grid gap-7 lg:grid-cols-[1fr_280px] lg:gap-9">
        <div>
          {list.items.length === 0 ? (
            <EmptyState
              icon={<BookMarked className="h-5 w-5" />}
              title="This shelf is empty"
              description={
                list.access.canEdit
                  ? "Add the first book from the list editor — search the catalogue by title, author or subject."
                  : "The owner has not added any books yet. Check back after the next revision."
              }
              action={
                list.access.canEdit ? (
                  <Link href={`/lists/${list.id}/edit`} className="btn-primary btn-small">
                    Add books
                  </Link>
                ) : null
              }
            />
          ) : (
            <ol className="space-y-2.5">
              {list.items.map((item, index) => (
                <li
                  key={item.id}
                  className="group flex gap-3 rounded-xl border border-paper-300 bg-paper-50 p-3 transition hover:border-paper-300 hover:shadow-sm sm:gap-4"
                >
                  <span className="mt-1 w-5 shrink-0 text-right font-mono text-[11px] text-ink-900/30">
                    {index + 1}
                  </span>
                  <div className="w-12 shrink-0">
                    <BookCover title={item.title} author={item.authors} coverUrl={item.cover_url} size="sm" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/books/${item.book_id}`}
                      className="display line-clamp-2 text-[15px] font-semibold leading-snug text-ink-950 hover:underline hover:decoration-brass-500/50 hover:underline-offset-4"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-0.5 truncate text-[11px] text-ink-900/50">{item.authors}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <AvailabilityBadge available={item.available_count} queue={item.queue_length} />
                      {item.pub_year ? (
                        <span className="text-[10px] text-ink-900/35">{item.pub_year}</span>
                      ) : null}
                    </div>
                    {item.note ? (
                      <p className="mt-2 border-l border-brass-400/50 pl-2.5 text-[11px] italic leading-5 text-ink-900/50">
                        {item.note}
                      </p>
                    ) : null}
                    <p className="mt-1.5 text-[10px] text-ink-900/30">
                      Added by {item.added_by_name} · {formatDate(item.added_at)}
                    </p>
                  </div>

                  {list.access.canEdit ? (
                    <div className="flex shrink-0 flex-col items-center gap-0.5 opacity-50 transition group-hover:opacity-100">
                      <ActionForm action={moveListItemAction} className="inline" hideSuccess>
                        <input type="hidden" name="listId" value={list.id} />
                        <input type="hidden" name="itemId" value={item.id} />
                        <input type="hidden" name="direction" value="up" />
                        <SubmitButton
                          className="grid h-6 w-6 place-items-center rounded text-ink-900/40 hover:bg-paper-200 hover:text-ink-900 disabled:opacity-25"
                          ariaLabel="Move up"
                          disabled={index === 0}
                          pendingLabel=""
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                        </SubmitButton>
                      </ActionForm>
                      <ActionForm action={moveListItemAction} className="inline" hideSuccess>
                        <input type="hidden" name="listId" value={list.id} />
                        <input type="hidden" name="itemId" value={item.id} />
                        <input type="hidden" name="direction" value="down" />
                        <SubmitButton
                          className="grid h-6 w-6 place-items-center rounded text-ink-900/40 hover:bg-paper-200 hover:text-ink-900 disabled:opacity-25"
                          ariaLabel="Move down"
                          disabled={index === list.items.length - 1}
                          pendingLabel=""
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                        </SubmitButton>
                      </ActionForm>
                      <ActionForm action={removeListItemAction} className="inline" hideSuccess>
                        <input type="hidden" name="listId" value={list.id} />
                        <input type="hidden" name="itemId" value={item.id} />
                        <SubmitButton
                          className="grid h-6 w-6 place-items-center rounded text-ink-900/30 hover:bg-clay-50 hover:text-clay-600"
                          ariaLabel="Remove from list"
                          confirmMessage="Remove this book from the list?"
                          pendingLabel=""
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </SubmitButton>
                      </ActionForm>
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          )}

          {list.access.canEdit ? (
            <div className="mt-5 flex items-center justify-between rounded-xl border border-dashed border-paper-300 bg-paper-50/60 px-4 py-3">
              <p className="text-[12px] text-ink-900/45">
                Add, remove or reorder books from the list editor.
              </p>
              <Link href={`/lists/${list.id}/edit`} className="btn-secondary btn-small">
                Open editor
              </Link>
            </div>
          ) : null}
        </div>

        <aside className="space-y-5">
          <div className="card p-5">
            <p className="eyebrow">Owner</p>
            <div className="mt-3 flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-ink-900 text-[11px] font-bold text-paper-50">
                {initials(list.owner_name)}
              </span>
              <div>
                <p className="text-[13px] font-semibold text-ink-950">{list.owner_name}</p>
                <p className="text-[10px] text-ink-900/40">{list.owner_email}</p>
              </div>
            </div>
            {list.course_code ? (
              <p className="mt-3 text-[11px] text-ink-900/50">
                {list.course_code}
                {list.term ? ` · ${list.term}` : ""}
              </p>
            ) : null}
          </div>

          <div className="card p-5">
            <p className="flex items-center gap-2 eyebrow">
              <Users className="h-3.5 w-3.5" aria-hidden />
              Collaborators
            </p>
            {list.collaborators.length > 0 ? (
              <ul className="mt-3 space-y-2.5">
                {list.collaborators.map((collaborator) => (
                  <li key={collaborator.user_id} className="flex items-center gap-2.5">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-moss-100 text-[9px] font-bold text-moss-700">
                      {initials(collaborator.full_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] text-ink-900/70">{collaborator.full_name}</p>
                      <p className="text-[9px] uppercase tracking-[0.1em] text-ink-900/35">
                        {collaborator.permission.toLowerCase()}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[11px] leading-5 text-ink-900/40">
                No collaborators yet. The owner can invite an editor or viewer by email.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-paper-300 bg-paper-50 p-5">
            <p className="eyebrow">Visibility</p>
            <p className="mt-2 flex items-center gap-2 text-[13px] font-semibold text-ink-950">
              <VisibilityIcon visibility={list.visibility} />
              {VISIBILITY_LABELS[list.visibility]}
            </p>
            <p className="mt-2 text-[11px] leading-5 text-ink-900/45">
              {list.visibility === "PRIVATE"
                ? "Only the owner and explicitly invited collaborators can open this list."
                : list.visibility === "UNLISTED"
                  ? "Anyone with the link can read it. It never appears in search or discovery."
                  : list.visibility === "INSTITUTION"
                    ? "Any signed-in member can read and find this list. Only collaborators can edit."
                    : "Anyone can read this list, including visitors who are not signed in."}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
