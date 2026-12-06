import Link from "next/link";
import { BookOpen, Filter, Search, SlidersHorizontal, X } from "lucide-react";
import { searchCatalogue, type SortKey } from "@/server/catalogue";
import { formatLanguage } from "@/lib/format";
import { BookCard } from "@/components/book-card";
import { PageHeader, EmptyState } from "@/components/page-parts";
import { Pagination } from "@/components/pagination";
import { SortSelect } from "@/components/sort-select";

type SearchParams = Record<string, string | string[] | undefined>;

function valueOf(params: SearchParams, key: string): string {
  const value = params[key];
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function parseYear(value: string): number | null {
  const year = Number(value);
  return Number.isFinite(year) && year >= 1400 && year <= 2100 ? year : null;
}

export default async function CataloguePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const q = valueOf(params, "q").trim();
  const subject = valueOf(params, "subject").trim();
  const author = valueOf(params, "author").trim();
  const language = valueOf(params, "language").trim();
  const yearFrom = parseYear(valueOf(params, "yearFrom"));
  const yearTo = parseYear(valueOf(params, "yearTo"));
  const availableOnly = valueOf(params, "available") === "true";
  const sortParam = valueOf(params, "sort");
  const sort: SortKey = ["relevance", "newest", "title", "availability"].includes(sortParam)
    ? (sortParam as SortKey)
    : q
      ? "relevance"
      : "title";
  const cursor = valueOf(params, "cursor") || undefined;

  const result = await searchCatalogue({
    q,
    subject,
    author,
    language,
    yearFrom,
    yearTo,
    availableOnly,
    sort,
    cursor,
    perPage: 24,
  });

  function href(overrides: Record<string, string | undefined>): string {
    const next = new URLSearchParams();
    const base: Record<string, string | undefined> = {
      q: q || undefined,
      subject: subject || undefined,
      author: author || undefined,
      language: language || undefined,
      yearFrom: yearFrom ? String(yearFrom) : undefined,
      yearTo: yearTo ? String(yearTo) : undefined,
      available: availableOnly ? "true" : undefined,
      sort: sort !== "relevance" ? sort : undefined,
    };
    for (const [key, value] of Object.entries(base)) {
      if (value) next.set(key, value);
    }
    for (const [key, value] of Object.entries(overrides)) {
      if (value === undefined) next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    return query ? `/catalogue?${query}` : "/catalogue";
  }

  const activeFilters = [
    subject ? { label: `Subject: ${subject}`, clear: href({ subject: undefined, page: undefined }) } : null,
    author ? { label: `Author: ${author}`, clear: href({ author: undefined, page: undefined }) } : null,
    language
      ? { label: `Language: ${formatLanguage(language)}`, clear: href({ language: undefined, page: undefined }) }
      : null,
    yearFrom || yearTo
      ? {
          label: `Year: ${yearFrom ?? "…"}–${yearTo ?? "…"}`,
          clear: href({ yearFrom: undefined, yearTo: undefined, page: undefined }),
        }
      : null,
    availableOnly
      ? { label: "Available now", clear: href({ available: undefined, page: undefined }) }
      : null,
  ].filter(Boolean) as Array<{ label: string; clear: string }>;

  const tooShort = q.length === 1;
  const hasFilters = Boolean(subject || author || language || yearFrom || yearTo || availableOnly);

  const facets = (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Availability</p>
        <div className="mt-2.5 space-y-1">
          <Link
            href={href({ available: undefined, page: undefined })}
            className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[12px] transition ${
              !availableOnly ? "bg-ink-900 text-paper-50" : "text-ink-900/60 hover:bg-paper-200"
            }`}
          >
            <span>All books</span>
            <span className={!availableOnly ? "text-paper-200/60" : "text-ink-900/35"}>
              {result.facets.available + result.facets.unavailable}
            </span>
          </Link>
          <Link
            href={href({ available: "true", page: undefined })}
            className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[12px] transition ${
              availableOnly ? "bg-ink-900 text-paper-50" : "text-ink-900/60 hover:bg-paper-200"
            }`}
          >
            <span>Available now</span>
            <span className={availableOnly ? "text-paper-200/60" : "text-ink-900/35"}>
              {result.facets.available}
            </span>
          </Link>
        </div>
      </div>

      <div>
        <p className="eyebrow">Subject</p>
        <div className="mt-2.5 space-y-0.5">
          <Link
            href={href({ subject: undefined, page: undefined })}
            className={`block rounded-lg px-2.5 py-1 text-[12px] transition ${
              !subject ? "font-semibold text-ink-950" : "text-ink-900/55 hover:bg-paper-200"
            }`}
          >
            All subjects
          </Link>
          {result.facets.subjects.slice(0, 14).map((facet) => (
            <Link
              key={facet.name}
              href={href({ subject: facet.name, page: undefined })}
              className={`flex items-center justify-between rounded-lg px-2.5 py-1 text-[12px] transition ${
                subject === facet.name
                  ? "bg-paper-200 font-semibold text-ink-950"
                  : "text-ink-900/55 hover:bg-paper-200"
              }`}
            >
              <span className="truncate pr-2">{facet.name}</span>
              <span className="text-[10px] text-ink-900/30">{facet.count}</span>
            </Link>
          ))}
        </div>
      </div>

      <div>
        <p className="eyebrow">Publication year</p>
        <form action="/catalogue" method="get" className="mt-2.5">
          {q ? <input type="hidden" name="q" value={q} /> : null}
          {subject ? <input type="hidden" name="subject" value={subject} /> : null}
          {author ? <input type="hidden" name="author" value={author} /> : null}
          {language ? <input type="hidden" name="language" value={language} /> : null}
          {availableOnly ? <input type="hidden" name="available" value="true" /> : null}
          <div className="flex items-center gap-2">
            <input
              type="number"
              name="yearFrom"
              min={1400}
              max={2100}
              defaultValue={yearFrom ?? ""}
              placeholder={String(result.facets.yearMin ?? 1400)}
              aria-label="Year from"
              className="input px-2.5 py-1.5 text-[12px]"
            />
            <span className="text-ink-900/30">–</span>
            <input
              type="number"
              name="yearTo"
              min={1400}
              max={2100}
              defaultValue={yearTo ?? ""}
              placeholder={String(result.facets.yearMax ?? 2100)}
              aria-label="Year to"
              className="input px-2.5 py-1.5 text-[12px]"
            />
          </div>
          <button type="submit" className="btn-secondary btn-small mt-2 w-full">
            Apply year range
          </button>
        </form>
      </div>

      <div>
        <p className="eyebrow">Language</p>
        <form action="/catalogue" method="get" className="mt-2.5">
          {q ? <input type="hidden" name="q" value={q} /> : null}
          {subject ? <input type="hidden" name="subject" value={subject} /> : null}
          {author ? <input type="hidden" name="author" value={author} /> : null}
          {availableOnly ? <input type="hidden" name="available" value="true" /> : null}
          <select name="language" defaultValue={language} className="select py-2 text-[12px]">
            <option value="">Any language</option>
            {result.facets.languages.map((facet) => (
              <option key={facet.name} value={facet.name}>
                {formatLanguage(facet.name)} ({facet.count})
              </option>
            ))}
          </select>
          <button type="submit" className="btn-secondary btn-small mt-2 w-full">
            Apply language
          </button>
        </form>
      </div>

      {activeFilters.length > 0 ? (
        <Link href="/catalogue" className="btn-ghost btn-small w-full border border-paper-300">
          <X className="h-3.5 w-3.5" aria-hidden />
          Clear all filters
        </Link>
      ) : null}
    </div>
  );

  return (
    <div className="wrap py-9">
      <PageHeader
        eyebrow="Catalogue"
        title="The collection"
        description="Every record shows its editions, physical copies and live queue. Filter by subject, author, year or language; availability is counted, never assumed."
        actions={
          <div className="flex items-center gap-2 text-[12px] text-ink-900/45">
            <BookOpen className="h-4 w-4" aria-hidden />
            {result.total} work{result.total === 1 ? "" : "s"} found
          </div>
        }
      />

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <form action="/catalogue" method="get" role="search" className="flex flex-1 items-center gap-2 rounded-2xl border border-paper-300 bg-paper-50 p-1.5 shadow-sm focus-within:border-brass-500 focus-within:ring-2 focus-within:ring-brass-500/15">
          {subject ? <input type="hidden" name="subject" value={subject} /> : null}
          {author ? <input type="hidden" name="author" value={author} /> : null}
          {language ? <input type="hidden" name="language" value={language} /> : null}
          {yearFrom ? <input type="hidden" name="yearFrom" value={yearFrom} /> : null}
          {yearTo ? <input type="hidden" name="yearTo" value={yearTo} /> : null}
          {availableOnly ? <input type="hidden" name="available" value="true" /> : null}
          <Search className="ml-2.5 h-4 w-4 shrink-0 text-ink-900/35" aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Title, author or subject…"
            aria-label="Search the catalogue"
            className="min-w-0 flex-1 border-0 bg-transparent py-2 text-[13px] text-ink-900 placeholder:text-ink-900/35 focus:outline-none"
          />
          <button type="submit" className="btn-primary btn-small shrink-0">
            Search
          </button>
        </form>

        <div className="flex items-center gap-3">
          {result.fallbackUsed ? (
            <span className="hidden text-[11px] text-brass-600 sm:inline">
              Showing close title matches
            </span>
          ) : null}
          <SortSelect
            value={sort}
            options={[
              ...(q ? [{ value: "relevance", label: "Relevance" }] : []),
              { value: "title", label: "Title A–Z" },
              { value: "newest", label: "Newest first" },
              { value: "availability", label: "Most available" },
            ]}
          />
        </div>
      </div>

      {activeFilters.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-ink-900/35" aria-hidden />
          {activeFilters.map((filter) => (
            <Link
              key={filter.label}
              href={filter.clear}
              className="pill border-paper-300 bg-paper-50 text-ink-900/60 hover:border-clay-500/30 hover:text-clay-600"
            >
              {filter.label}
              <X className="h-3 w-3" aria-hidden />
            </Link>
          ))}
        </div>
      ) : null}

      <div className="mt-7 grid gap-7 lg:grid-cols-[220px_1fr] lg:gap-9">
        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <div className="mb-4 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-900/45">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
              Refine
            </div>
            {facets}
          </div>
        </aside>

        <div>
          <details className="mb-5 rounded-xl border border-paper-300 bg-paper-50 lg:hidden">
            <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-[13px] font-medium text-ink-900">
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              Filters
              {activeFilters.length > 0 ? (
                <span className="ml-auto rounded-full bg-ink-900 px-2 py-0.5 text-[10px] text-paper-50">
                  {activeFilters.length}
                </span>
              ) : null}
            </summary>
            <div className="border-t border-paper-300 px-4 py-4">{facets}</div>
          </details>

          {tooShort ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="Keep typing"
              description="Search needs at least two characters. Try a title, an author, or a subject."
              action={
                <Link href="/catalogue" className="btn-secondary btn-small">
                  Browse everything
                </Link>
              }
            />
          ) : result.books.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No records match this combination"
              description={
                hasFilters
                  ? "Nothing in the catalogue satisfies every active filter. Try removing the most restrictive one — often the subject or year range — or search for a broader term."
                  : `We could not find anything for “${q}”. Try a shorter phrase, or browse a subject from the sidebar.`
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link href={href({ subject: undefined, page: undefined })} className="btn-secondary btn-small">
                    Remove subject filter
                  </Link>
                  <Link href="/catalogue" className="btn-primary btn-small">
                    Start over
                  </Link>
                </div>
              }
            />
          ) : (
            <>
              <div className="grid gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
                {result.books.map((book) => (
                  <BookCard key={book.id} book={book} variant="grid" />
                ))}
              </div>
              <Pagination
                nextHref={result.nextCursor ? href({ cursor: result.nextCursor }) : null}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
