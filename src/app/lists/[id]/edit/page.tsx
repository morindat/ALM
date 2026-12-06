import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { requireActor } from "@/lib/auth";
import { getListDetail } from "@/server/lists";
import { getAvailableNow, searchCatalogue } from "@/server/catalogue";
import { initials } from "@/lib/format";
import {
  addListItemAction,
  deleteListAction,
  inviteCollaboratorAction,
  moveListItemAction,
  removeCollaboratorAction,
  removeListItemAction,
} from "@/actions/lists";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { BookCover } from "@/components/book-cover";
import { AvailabilityBadge } from "@/components/availability-badge";
import { ListMetaForm } from "@/components/list-meta-form";

export default async function EditListPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { id } = await params;
  const listId = Number(id);
  if (!Number.isFinite(listId)) notFound();

  const actor = await requireActor(`/lists/${listId}/edit`);
  const list = await getListDetail(listId, actor);
  if (!list || !list.access.canEdit) notFound();

  const query = (await searchParams).q?.trim() ?? "";
  const onList = new Set(list.items.map((item) => item.book_id));
  const searchResult = query.length >= 2 ? await searchCatalogue({ q: query, perPage: 8 }) : null;
  const suggestions = query ? [] : await getAvailableNow(6);

  return (
    <div className="wrap py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/lists/${list.id}`}
          className="inline-flex items-center gap-1.5 text-[12px] text-ink-900/45 hover:text-ink-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Back to the list
        </Link>
        <Link href={`/lists/${list.id}`} className="btn-secondary btn-small">
          View as a reader
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      <div className="mt-5">
        <p className="eyebrow">List editor</p>
        <h1 className="display mt-1.5 text-balance text-[30px] font-semibold text-ink-950 sm:text-[36px]">
          Editing “{list.title}”
        </h1>
        <p className="mt-2 text-[12px] text-ink-900/50">
          {list.access.role === "OWNER"
            ? "As the owner you can change the title, audience, collaborators and contents."
            : "As an editor you can add, remove and reorder books. Only the owner can change the list's settings."}
        </p>
      </div>

      <div className="mt-9 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-8">
          <section>
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Contents</p>
                <h2 className="display mt-1 text-[22px] font-semibold text-ink-950">
                  Books on this list
                </h2>
              </div>
              <span className="text-[11px] text-ink-900/35">{list.items.length} items</span>
            </div>

            {list.items.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-paper-300 bg-paper-50/60 px-4 py-6 text-center text-[12px] text-ink-900/45">
                No books yet. Search below to add the first one.
              </p>
            ) : (
              <ol className="mt-3 space-y-2">
                {list.items.map((item, index) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-paper-300 bg-paper-50 p-2.5"
                  >
                    <span className="w-5 shrink-0 text-right font-mono text-[10px] text-ink-900/30">
                      {index + 1}
                    </span>
                    <div className="w-10 shrink-0">
                      <BookCover title={item.title} author={item.authors} coverUrl={item.cover_url} size="xs" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/books/${item.book_id}`}
                        className="line-clamp-1 text-[13px] font-semibold text-ink-900 hover:underline"
                      >
                        {item.title}
                      </Link>
                      <p className="truncate text-[10px] text-ink-900/45">{item.authors}</p>
                      {item.note ? (
                        <p className="mt-0.5 line-clamp-1 text-[10px] italic text-ink-900/40">{item.note}</p>
                      ) : null}
                    </div>
                    <div className="hidden sm:block">
                      <AvailabilityBadge available={item.available_count} queue={item.queue_length} />
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <ActionForm action={moveListItemAction} className="inline" hideSuccess>
                        <input type="hidden" name="listId" value={list.id} />
                        <input type="hidden" name="itemId" value={item.id} />
                        <input type="hidden" name="direction" value="up" />
                        <SubmitButton
                          className="grid h-7 w-7 place-items-center rounded text-ink-900/40 hover:bg-paper-200 hover:text-ink-900 disabled:opacity-20"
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
                          className="grid h-7 w-7 place-items-center rounded text-ink-900/40 hover:bg-paper-200 hover:text-ink-900 disabled:opacity-20"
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
                          className="grid h-7 w-7 place-items-center rounded text-ink-900/30 hover:bg-clay-50 hover:text-clay-600"
                          ariaLabel="Remove from list"
                          confirmMessage="Remove this book from the list?"
                          pendingLabel=""
                        >
                          <X className="h-3.5 w-3.5" aria-hidden />
                        </SubmitButton>
                      </ActionForm>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="rounded-2xl border border-paper-300 bg-paper-50 p-5">
            <p className="eyebrow">Add books</p>
            <h2 className="display mt-1 text-[20px] font-semibold text-ink-950">
              Search the catalogue
            </h2>
            <form action={`/lists/${list.id}/edit`} method="get" className="mt-3 flex items-center gap-2 rounded-xl border border-paper-300 bg-paper-100/60 p-1">
              <Search className="ml-2 h-4 w-4 shrink-0 text-ink-900/35" aria-hidden />
              <input
                type="search"
                name="q"
                defaultValue={query}
                placeholder="Title, author or subject…"
                aria-label="Search the catalogue to add a book"
                className="min-w-0 flex-1 border-0 bg-transparent py-2 text-[13px] text-ink-900 placeholder:text-ink-900/35 focus:outline-none"
              />
              <button type="submit" className="btn-primary btn-small shrink-0">
                Search
              </button>
            </form>

            <p className="mt-3 text-[11px] text-ink-900/35">
              {query
                ? searchResult && searchResult.books.length > 0
                  ? `${searchResult.total} match${searchResult.total === 1 ? "" : "es"} for “${query}”.`
                  : `No matches for “${query}”.`
                : "Six books available right now — or search for something specific."}
            </p>

            <div className="mt-3 space-y-1.5">
              {(searchResult?.books ?? suggestions).map((book) => {
                const already = onList.has(book.id);
                return (
                  <div
                    key={book.id}
                    className="flex items-center gap-3 rounded-lg border border-paper-300/80 bg-paper-50 px-2.5 py-2"
                  >
                    <div className="w-8 shrink-0">
                      <BookCover title={book.title} author={book.authors} coverUrl={book.cover_url} size="xs" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link href={`/books/${book.id}`} className="line-clamp-1 text-[12px] font-medium text-ink-900 hover:underline">
                        {book.title}
                      </Link>
                      <p className="truncate text-[10px] text-ink-900/45">{book.authors}</p>
                    </div>
                    <div className="hidden md:block">
                      <AvailabilityBadge available={book.available_count} queue={book.queue_length} />
                    </div>
                    {already ? (
                      <span className="flex items-center gap-1 text-[10px] font-medium text-moss-700">
                        <Check className="h-3 w-3" aria-hidden />
                        On list
                      </span>
                    ) : (
                      <ActionForm action={addListItemAction} className="inline">
                        <input type="hidden" name="listId" value={list.id} />
                        <input type="hidden" name="bookId" value={book.id} />
                        <SubmitButton className="btn-secondary btn-small" pendingLabel="Adding…">
                          <Plus className="h-3 w-3" aria-hidden />
                          Add
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          {list.access.canManage ? (
            <>
              <div className="card p-5">
                <p className="eyebrow">List settings</p>
                <h2 className="display mt-1 text-[19px] font-semibold text-ink-950">
                  Title, type and audience
                </h2>
                <div className="mt-4">
                  <ListMetaForm list={list} />
                </div>
              </div>

              <div className="card p-5">
                <p className="flex items-center gap-1.5 eyebrow">
                  <UserPlus className="h-3.5 w-3.5" aria-hidden />
                  Collaborators
                </p>
                <p className="mt-2 text-[11px] leading-5 text-ink-900/45">
                  Invite a member by email. Editors can change contents; viewers can read a private
                  list they were invited to.
                </p>
                <ActionForm action={inviteCollaboratorAction} className="mt-3 space-y-2">
                  <input type="hidden" name="listId" value={list.id} />
                  <input
                    name="email"
                    type="email"
                    required
                    placeholder="member@ashoka.edu.in"
                    aria-label="Collaborator email"
                    className="input py-2 text-[12px]"
                  />
                  <div className="flex gap-2">
                    <select name="permission" className="select py-2 text-[12px]" aria-label="Permission">
                      <option value="VIEWER">Viewer</option>
                      <option value="EDITOR">Editor</option>
                    </select>
                    <SubmitButton className="btn-secondary btn-small shrink-0" pendingLabel="Inviting…">
                      Invite
                    </SubmitButton>
                  </div>
                </ActionForm>

                {list.collaborators.length > 0 ? (
                  <ul className="mt-4 space-y-2 border-t border-paper-300 pt-3">
                    {list.collaborators.map((collaborator) => (
                      <li key={collaborator.user_id} className="flex items-center gap-2">
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-moss-100 text-[9px] font-bold text-moss-700">
                          {initials(collaborator.full_name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] text-ink-900/70">{collaborator.full_name}</p>
                          <p className="text-[9px] uppercase tracking-[0.1em] text-ink-900/35">
                            {collaborator.permission.toLowerCase()}
                          </p>
                        </div>
                        <ActionForm action={removeCollaboratorAction} className="inline" hideSuccess>
                          <input type="hidden" name="listId" value={list.id} />
                          <input type="hidden" name="userId" value={collaborator.user_id} />
                          <SubmitButton
                            className="grid h-6 w-6 place-items-center rounded text-ink-900/30 hover:bg-clay-50 hover:text-clay-600"
                            ariaLabel={`Remove ${collaborator.full_name}`}
                            confirmMessage={`Remove ${collaborator.full_name} from this list?`}
                            pendingLabel=""
                          >
                            <X className="h-3 w-3" aria-hidden />
                          </SubmitButton>
                        </ActionForm>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <div className="rounded-2xl border border-clay-500/20 bg-clay-50/50 p-5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-clay-600">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
                  Danger zone
                </p>
                <p className="mt-2 text-[11px] leading-5 text-ink-900/55">
                  Deleting a list removes its items and collaborator invitations. The books
                  themselves are untouched.
                </p>
                <ActionForm action={deleteListAction} className="mt-3">
                  <input type="hidden" name="listId" value={list.id} />
                  <SubmitButton
                    className="btn-danger btn-small w-full"
                    confirmMessage={`Delete the list “${list.title}”? This cannot be undone.`}
                    pendingLabel="Deleting…"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    Delete this list
                  </SubmitButton>
                </ActionForm>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-paper-300 bg-paper-50 p-5 text-[12px] leading-5 text-ink-900/50">
              You are an editor on this list. The owner manages its title, visibility and
              collaborators.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
