import Link from "next/link";
import { BookMarked, Plus, Search } from "lucide-react";
import { getActor } from "@/lib/auth";
import { discoverLists, getListsForUser } from "@/server/lists";
import { LIST_KIND_LABELS } from "@/lib/authz";
import { ListCard } from "@/components/list-card";
import { PageHeader, EmptyState } from "@/components/page-parts";

export default async function ListsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kind?: string }>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const kind = params.kind ?? "";
  const actor = await getActor();

  const [lists, mine] = await Promise.all([
    discoverLists(actor?.id ?? null, { q, kind }),
    actor ? getListsForUser(actor.id) : Promise.resolve([]),
  ]);

  const mineIds = new Set(mine.map((list) => list.id));
  const discovery = lists.filter((list) => !mineIds.has(list.id));

  return (
    <div className="wrap py-9">
      <PageHeader
        eyebrow="Reading lists"
        title="Shelves with an audience"
        description="Course reading lists, thematic collections and private piles, all pointing at live catalogue records. Owners choose the visibility; collaborators edit; everyone else reads."
        actions={
          actor ? (
            <Link href="/lists/new" className="btn-primary">
              <Plus className="h-4 w-4" aria-hidden />
              New list
            </Link>
          ) : (
            <Link href="/login" className="btn-primary">
              Sign in to create a list
            </Link>
          )
        }
      />

      <form
        action="/lists"
        method="get"
        className="mt-6 flex flex-col gap-2 rounded-2xl border border-paper-300 bg-paper-50 p-2 sm:flex-row sm:items-center"
      >
        <div className="flex flex-1 items-center gap-2">
          <Search className="ml-2 h-4 w-4 shrink-0 text-ink-900/35" aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search list titles and descriptions…"
            aria-label="Search reading lists"
            className="min-w-0 flex-1 border-0 bg-transparent py-2 text-[13px] text-ink-900 placeholder:text-ink-900/35 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            name="kind"
            defaultValue={kind}
            aria-label="Filter by list type"
            className="select w-auto py-1.5 text-[12px]"
          >
            <option value="">All types</option>
            {Object.entries(LIST_KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <button type="submit" className="btn-primary btn-small">
            Filter
          </button>
        </div>
      </form>

      {actor && mine.length > 0 ? (
        <section className="mt-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Yours</p>
              <h2 className="display mt-1 text-[24px] font-semibold text-ink-950">
                Lists you own or contribute to
              </h2>
            </div>
            <Link href="/me" className="text-[12px] text-ink-900/45 hover:text-ink-900">
              My library →
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((list) => (
              <ListCard key={list.id} list={list} showRole />
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">{q || kind ? "Filtered" : "Discover"}</p>
            <h2 className="display mt-1 text-[24px] font-semibold text-ink-950">
              {q
                ? `Lists matching “${q}”`
                : kind
                  ? `${LIST_KIND_LABELS[kind as keyof typeof LIST_KIND_LABELS] ?? "Selected"} lists`
                  : "Public and institution lists"}
            </h2>
            <p className="mt-1 text-[12px] text-ink-900/45">
              Only lists whose visibility admits you are shown. Unlisted lists are reachable by
              link, never from this page.
            </p>
          </div>
          <span className="text-[11px] text-ink-900/35">
            {discovery.length} list{discovery.length === 1 ? "" : "s"}
          </span>
        </div>

        {discovery.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              icon={<BookMarked className="h-5 w-5" />}
              title={q ? "No lists match that search" : "No lists to discover yet"}
              description={
                q
                  ? "Try a broader phrase, or clear the search to browse every list you are allowed to see."
                  : actor
                    ? "Start the first one: a course list, a reading group shelf, or a private pile."
                    : "Sign in to see institution lists, or create the first public list."
              }
              action={
                q ? (
                  <Link href="/lists" className="btn-secondary btn-small">
                    Clear search
                  </Link>
                ) : actor ? (
                  <Link href="/lists/new" className="btn-primary btn-small">
                    Create a list
                  </Link>
                ) : (
                  <Link href="/login" className="btn-primary btn-small">
                    Sign in
                  </Link>
                )
              }
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {discovery.map((list) => (
              <ListCard key={list.id} list={list} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
