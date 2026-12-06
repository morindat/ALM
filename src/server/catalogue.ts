import { query, queryOne } from "@/lib/db";
import type { Visibility } from "@/lib/authz";

export interface BookCard {
  id: number;
  title: string;
  subtitle: string | null;
  pub_year: number | null;
  language: string;
  cover_url: string | null;
  available_count: number;
  copy_count: number;
  edition_count: number;
  queue_length: number;
  rating_avg: number | null;
  rating_count: number;
  authors: string | null;
  subjects: string[];
  match_reason?: string;
}

export type SortKey = "relevance" | "newest" | "title" | "availability";

export interface CatalogueFilters {
  q?: string;
  subject?: string;
  author?: string;
  language?: string;
  yearFrom?: number | null;
  yearTo?: number | null;
  availableOnly?: boolean;
  sort?: SortKey;
  cursor?: string;
  perPage?: number;
}

export interface FacetCount {
  name: string;
  count: number;
}

export interface Facets {
  subjects: FacetCount[];
  authors: FacetCount[];
  languages: FacetCount[];
  yearMin: number | null;
  yearMax: number | null;
  available: number;
  unavailable: number;
}

export interface SearchResult {
  books: BookCard[];
  total: number;
  perPage: number;
  nextCursor: string | null;
  facets: Facets;
  fallbackUsed: boolean;
}

type SearchCursor = {
  sort: SortKey;
  id: number;
  title?: string;
  yearKey?: number;
  available?: number;
  queue?: number;
  rank?: number;
};

function readCursor(value: string | undefined, sort: SortKey): SearchCursor | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as SearchCursor;
    if (parsed.sort !== sort || !Number.isSafeInteger(parsed.id) || parsed.id < 1) return null;
    if (sort === "title" && typeof parsed.title !== "string") return null;
    if (sort === "newest" && typeof parsed.yearKey !== "number") return null;
    if (sort === "availability" && (typeof parsed.available !== "number" || typeof parsed.title !== "string")) return null;
    if (sort === "relevance" && [parsed.rank, parsed.available, parsed.queue].some((part) => typeof part !== "number")) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCursor(row: BookCard & { rank: number; cursor_title?: string }, sort: SortKey): string {
  const cursorTitle = row.cursor_title ?? row.title.toLowerCase();
  const value: SearchCursor = { sort, id: row.id };
  if (sort === "title") value.title = cursorTitle;
  if (sort === "newest") {
    value.yearKey = row.pub_year ?? 0;
    value.title = cursorTitle;
  }
  if (sort === "availability") {
    value.available = row.available_count;
    value.title = cursorTitle;
  }
  if (sort === "relevance") {
    value.rank = row.rank;
    value.available = row.available_count;
    value.queue = row.queue_length;
  }
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function cursorPredicate(sort: SortKey, cursor: SearchCursor, firstParam: number): { sql: string; values: unknown[] } {
  const p = (offset: number, type: string) => `$${firstParam + offset}::${type}`;
  if (sort === "title") {
    return { sql: `(lower(title), id) > (${p(0, "text")}, ${p(1, "bigint")})`, values: [cursor.title, cursor.id] };
  }
  if (sort === "newest") {
    return {
      sql: `(COALESCE(pub_year, 0) < ${p(0, "int")} OR (COALESCE(pub_year, 0) = ${p(0, "int")} AND (lower(title), id) > (${p(1, "text")}, ${p(2, "bigint")})))`,
      values: [cursor.yearKey, cursor.title ?? "", cursor.id],
    };
  }
  if (sort === "availability") {
    return {
      sql: `(available_count < ${p(0, "int")} OR (available_count = ${p(0, "int")} AND (lower(title), id) > (${p(1, "text")}, ${p(2, "bigint")})))`,
      values: [cursor.available, cursor.title, cursor.id],
    };
  }
  return {
    sql: `(rank < ${p(0, "real")} OR (rank = ${p(0, "real")} AND available_count < ${p(1, "int")}) OR (rank = ${p(0, "real")} AND available_count = ${p(1, "int")} AND queue_length > ${p(2, "int")}) OR (rank = ${p(0, "real")} AND available_count = ${p(1, "int")} AND queue_length = ${p(2, "int")} AND id < ${p(3, "bigint")}))`,
    values: [cursor.rank, cursor.available, cursor.queue, cursor.id],
  };
}

export const BOOK_FIELDS = `
  b.id, b.title, b.subtitle, b.pub_year, b.language, b.cover_url, b.available_count,
  (SELECT count(*)::int FROM editions e WHERE e.book_id = b.id) AS edition_count,
  (SELECT count(*)::int FROM catalogue_entries ce
     JOIN editions e ON e.id = ce.edition_id WHERE e.book_id = b.id) AS copy_count,
  (SELECT count(*)::int FROM holds h
    WHERE h.book_id = b.id AND h.status IN ('QUEUED','READY')) AS queue_length,
  (SELECT round(avg(r.rating)::numeric, 1) FROM book_ratings r WHERE r.book_id = b.id) AS rating_avg,
  (SELECT count(*)::int FROM book_ratings r WHERE r.book_id = b.id) AS rating_count,
  (SELECT string_agg(a.name, ', ' ORDER BY ba.author_order)
     FROM book_authors ba JOIN authors a ON a.id = ba.author_id
    WHERE ba.book_id = b.id) AS authors,
  (SELECT coalesce(array_agg(s.name::text ORDER BY s.name), '{}'::text[])
     FROM book_subjects bs JOIN subjects s ON s.id = bs.subject_id
    WHERE bs.book_id = b.id) AS subjects
`;

export async function getFacets(): Promise<Facets> {
  const [subjects, authors, languages, years, availability] = await Promise.all([
    query<FacetCount>(
      `SELECT s.name, count(*)::int AS count
         FROM book_subjects bs
         JOIN subjects s ON s.id = bs.subject_id
         JOIN books b ON b.id = bs.book_id
        WHERE b.archived_at IS NULL
        GROUP BY s.name
        ORDER BY count(*) DESC, s.name ASC`,
    ),
    query<FacetCount>(
      `SELECT a.name, count(*)::int AS count
         FROM book_authors ba
         JOIN authors a ON a.id = ba.author_id
         JOIN books b ON b.id = ba.book_id
        WHERE b.archived_at IS NULL
        GROUP BY a.name
        ORDER BY count(*) DESC, a.name ASC
        LIMIT 40`,
    ),
    query<FacetCount>(
      `SELECT language AS name, count(*)::int AS count
         FROM books WHERE archived_at IS NULL
        GROUP BY language ORDER BY count(*) DESC, language ASC`,
    ),
    queryOne<{ min_year: number | null; max_year: number | null }>(
      `SELECT min(pub_year)::int AS min_year, max(pub_year)::int AS max_year
         FROM books WHERE archived_at IS NULL`,
    ),
    queryOne<{ available: number; unavailable: number }>(
      `SELECT
         count(*) FILTER (WHERE available_count > 0)::int AS available,
         count(*) FILTER (WHERE available_count = 0)::int AS unavailable
       FROM books WHERE archived_at IS NULL`,
    ),
  ]);

  return {
    subjects,
    authors,
    languages,
    yearMin: years?.min_year ?? null,
    yearMax: years?.max_year ?? null,
    available: availability?.available ?? 0,
    unavailable: availability?.unavailable ?? 0,
  };
}

function orderBy(sort: SortKey): string {
  switch (sort) {
    case "newest":
      return "COALESCE(pub_year, 0) DESC, lower(title) ASC, id ASC";
    case "title":
      return "lower(title) ASC, id ASC";
    case "availability":
      return "available_count DESC, lower(title) ASC, id ASC";
    default:
      return "rank DESC, available_count DESC, queue_length ASC, id DESC";
  }
}

export async function searchCatalogue(filters: CatalogueFilters): Promise<SearchResult> {
  const q = filters.q?.trim() ?? "";
  if (q.length === 1) {
    return {
      books: [],
      total: 0,
      perPage: filters.perPage ?? 24,
      nextCursor: null,
      facets: await getFacets(),
      fallbackUsed: false,
    };
  }

  const perPage = Math.min(Math.max(filters.perPage ?? 24, 1), 48);
  const sort: SortKey = filters.sort ?? (q ? "relevance" : "title");
  const cursor = readCursor(filters.cursor, sort);
  const values: unknown[] = [
    q || null,
    filters.subject?.trim() || null,
    filters.author?.trim() || null,
    filters.yearFrom ?? null,
    filters.yearTo ?? null,
    Boolean(filters.availableOnly),
    filters.language?.trim() || null,
  ];
  const cursorClause = cursor ? cursorPredicate(sort, cursor, values.length + 1) : null;
  if (cursorClause) values.push(...cursorClause.values);
  values.push(perPage + 1);
  const limitParam = values.length;

  const rows = await query<BookCard & { total: number; rank: number; cursor_title: string }>(
    `WITH matched AS (
       SELECT ${BOOK_FIELDS},
              (CASE WHEN $1::text IS NULL THEN 0
                    ELSE ts_rank_cd(b.search_tsv, websearch_to_tsquery('english', $1))
               END) AS rank,
              lower(b.title) AS cursor_title
         FROM books b
        WHERE b.archived_at IS NULL
          AND ($1::text IS NULL OR b.search_tsv @@ websearch_to_tsquery('english', $1))
          AND ($2::text IS NULL OR EXISTS (
                SELECT 1 FROM book_subjects bs JOIN subjects s ON s.id = bs.subject_id
                 WHERE bs.book_id = b.id AND s.name = $2))
          AND ($3::text IS NULL OR EXISTS (
                SELECT 1 FROM book_authors ba JOIN authors a ON a.id = ba.author_id
                 WHERE ba.book_id = b.id AND a.name ILIKE '%' || $3 || '%'))
          AND ($4::int IS NULL OR b.pub_year >= $4)
          AND ($5::int IS NULL OR b.pub_year <= $5)
          AND (NOT $6::boolean OR b.available_count > 0)
          AND ($7::text IS NULL OR b.language = $7)
     )
      , counted AS (
       SELECT matched.*, count(*) OVER()::int AS total FROM matched
     )
     SELECT *
       FROM counted
      ${cursorClause ? `WHERE ${cursorClause.sql}` : ""}
      ORDER BY ${orderBy(sort)}
      LIMIT $${limitParam}`,
    values,
  );

  const total = rows[0]?.total ?? 0;
  const hasMore = rows.length > perPage;
  let books: (BookCard & { rank: number })[] = rows.slice(0, perPage).map((row) => ({
    ...row,
    subjects: row.subjects ?? [],
    match_reason: q ? `Matched “${q}”` : "In the catalogue",
  }));

  // Typo tolerance: if full-text search finds too little, add close title matches.
  let fallbackUsed = false;
  if (q && books.length < 3 && !cursor) {
    const existing = books.map((book) => book.id);
    const extra = await query<BookCard>(
      `SELECT ${BOOK_FIELDS}, similarity(b.title, $1) AS score
         FROM books b
        WHERE b.archived_at IS NULL
          AND similarity(b.title, $1) > 0.22
          AND b.id <> ALL($2::bigint[])
        ORDER BY score DESC, b.title ASC
        LIMIT 6`,
      [q, existing],
    );
    if (extra.length > 0) {
      fallbackUsed = true;
      books = [
        ...books,
        ...extra.slice(0, Math.max(0, perPage - books.length)).map((row) => ({
          ...row,
          subjects: row.subjects ?? [],
          match_reason: "Close title match",
          rank: 0,
          cursor_title: row.title.toLowerCase(),
        })),
      ];
    }
  }

  const nextCursor = hasMore && books.length >= perPage && !fallbackUsed
    ? writeCursor(books[perPage - 1], sort)
    : null;

  return {
    books,
    total: total + (fallbackUsed ? Math.max(0, books.length - rows.slice(0, perPage).length) : 0),
    perPage,
    nextCursor,
    facets: await getFacets(),
    fallbackUsed,
  };
}

export interface EditionRow {
  id: number;
  isbn13: string | null;
  year: number | null;
  pages: number | null;
  format: string;
  edition_statement: string | null;
  publisher: string | null;
  copies: number;
  available: number;
  on_loan: number;
  reserved: number;
}

export interface BookDetail {
  id: number;
  title: string;
  subtitle: string | null;
  description: string | null;
  pub_year: number | null;
  language: string;
  cover_url: string | null;
  available_count: number;
  archived_at: string | null;
  authors: string | null;
  subjects: string[];
  editions: EditionRow[];
  copy_count: number;
  queue_length: number;
  rating_avg: number | null;
  rating_count: number;
  my_hold: {
    id: number;
    status: "QUEUED" | "READY";
    position: number;
    queue_length: number;
    expires_at: string | null;
    placed_at: string;
    pickup_barcode: string | null;
  } | null;
  my_loan: {
    id: number;
    due_at: string;
    renewals: number;
    barcode: string;
  } | null;
  wishlisted: boolean;
  my_rating: number | null;
  lists: Array<{
    id: number;
    title: string;
    visibility: Visibility;
    list_kind: string;
    items: number;
  }>;
}

export async function getBookDetail(
  bookId: number,
  viewerId: number | null,
): Promise<BookDetail | null> {
  const book = await queryOne<
    Omit<BookDetail, "editions" | "my_hold" | "my_loan" | "wishlisted" | "my_rating" | "lists">
  >(
    `SELECT b.id, b.title, b.subtitle, b.description, b.pub_year, b.language, b.cover_url,
            b.available_count, b.archived_at,
            (SELECT string_agg(a.name, ', ' ORDER BY ba.author_order)
               FROM book_authors ba JOIN authors a ON a.id = ba.author_id
              WHERE ba.book_id = b.id) AS authors,
            (SELECT coalesce(array_agg(s.name::text ORDER BY s.name), '{}'::text[])
               FROM book_subjects bs JOIN subjects s ON s.id = bs.subject_id
              WHERE bs.book_id = b.id) AS subjects,
            (SELECT count(*)::int FROM catalogue_entries ce
               JOIN editions e ON e.id = ce.edition_id WHERE e.book_id = b.id) AS copy_count,
            (SELECT count(*)::int FROM holds h
              WHERE h.book_id = b.id AND h.status IN ('QUEUED','READY')) AS queue_length,
            (SELECT round(avg(r.rating)::numeric, 1) FROM book_ratings r WHERE r.book_id = b.id) AS rating_avg,
            (SELECT count(*)::int FROM book_ratings r WHERE r.book_id = b.id) AS rating_count
       FROM books b WHERE b.id = $1`,
    [bookId],
  );
  if (!book) return null;

  const editions = await query<EditionRow>(
    `SELECT e.id, e.isbn13::text AS isbn13, e.year, e.pages, e.format, e.edition_statement,
            p.name AS publisher,
            count(ce.id)::int AS copies,
            count(ce.id) FILTER (WHERE ce.status = 'AVAILABLE')::int AS available,
            count(ce.id) FILTER (WHERE ce.status = 'ON_LOAN')::int AS on_loan,
            count(ce.id) FILTER (WHERE ce.status = 'RESERVED')::int AS reserved
       FROM editions e
       LEFT JOIN publishers p ON p.id = e.publisher_id
       LEFT JOIN catalogue_entries ce ON ce.edition_id = e.id
      WHERE e.book_id = $1
      GROUP BY e.id, p.name
      ORDER BY e.year NULLS LAST, e.id`,
    [bookId],
  );

  let myHold: BookDetail["my_hold"] = null;
  let myLoan: BookDetail["my_loan"] = null;
  let wishlisted = false;
  let myRating: number | null = null;
  let lists: BookDetail["lists"] = [];

  if (viewerId != null) {
    myHold = await queryOne<NonNullable<BookDetail["my_hold"]>>(
      `SELECT h.id, h.status, h.expires_at, h.placed_at,
              (SELECT count(*)::int FROM holds h2
                WHERE h2.book_id = h.book_id AND h2.status IN ('QUEUED','READY')
                  AND h2.queue_seq <= h.queue_seq) AS position,
              (SELECT count(*)::int FROM holds h2
                WHERE h2.book_id = h.book_id AND h2.status IN ('QUEUED','READY')) AS queue_length,
              (SELECT ce.barcode FROM catalogue_entries ce
                WHERE ce.reserved_hold_id = h.id LIMIT 1) AS pickup_barcode
         FROM holds h
        WHERE h.book_id = $1 AND h.user_id = $2 AND h.status IN ('QUEUED','READY')
        LIMIT 1`,
      [bookId, viewerId],
    );

    myLoan = await queryOne<NonNullable<BookDetail["my_loan"]>>(
      `SELECT l.id, l.due_at, l.renewals, ce.barcode
         FROM loans l
         JOIN catalogue_entries ce ON ce.id = l.entry_id
         JOIN editions e ON e.id = ce.edition_id
        WHERE e.book_id = $1 AND l.user_id = $2 AND l.returned_at IS NULL
        ORDER BY l.due_at ASC LIMIT 1`,
      [bookId, viewerId],
    );

    const wishlistRow = await queryOne<{ present: boolean }>(
      `SELECT EXISTS(SELECT 1 FROM wishlist_items WHERE user_id = $1 AND book_id = $2) AS present`,
      [viewerId, bookId],
    );
    wishlisted = wishlistRow?.present ?? false;

    const ratingRow = await queryOne<{ rating: number }>(
      `SELECT rating FROM book_ratings WHERE user_id = $1 AND book_id = $2`,
      [viewerId, bookId],
    );
    myRating = ratingRow?.rating ?? null;

    lists = await query<BookDetail["lists"][number]>(
      `SELECT l.id, l.title, l.visibility, l.list_kind,
              (SELECT count(*)::int FROM list_items i2 WHERE i2.list_id = l.id) AS items
         FROM reading_lists l
         JOIN list_items i ON i.list_id = l.id
        WHERE i.book_id = $1
          AND (l.visibility IN ('PUBLIC','INSTITUTION')
               OR l.owner_id = $2
               OR EXISTS (SELECT 1 FROM list_collaborators c
                           WHERE c.list_id = l.id AND c.user_id = $2))
        ORDER BY l.updated_at DESC
        LIMIT 8`,
      [bookId, viewerId],
    );
  } else {
    lists = await query<BookDetail["lists"][number]>(
      `SELECT l.id, l.title, l.visibility, l.list_kind,
              (SELECT count(*)::int FROM list_items i2 WHERE i2.list_id = l.id) AS items
         FROM reading_lists l
         JOIN list_items i ON i.list_id = l.id
        WHERE i.book_id = $1 AND l.visibility = 'PUBLIC'
        ORDER BY l.updated_at DESC
        LIMIT 8`,
      [bookId],
    );
  }

  return {
    ...book,
    editions,
    my_hold: myHold,
    my_loan: myLoan,
    wishlisted,
    my_rating: myRating,
    lists,
  };
}

export async function getRelatedBooks(bookId: number, limit = 6): Promise<BookCard[]> {
  return query<BookCard>(
    `SELECT ${BOOK_FIELDS},
            (SELECT count(*)::int FROM book_subjects bs
              WHERE bs.book_id = b.id AND bs.subject_id IN (
                SELECT subject_id FROM book_subjects WHERE book_id = $1)) AS shared_subjects
       FROM books b
      WHERE b.id <> $1 AND b.archived_at IS NULL
        AND (
          EXISTS (SELECT 1 FROM book_subjects bs
                   WHERE bs.book_id = b.id AND bs.subject_id IN (
                     SELECT subject_id FROM book_subjects WHERE book_id = $1))
          OR EXISTS (SELECT 1 FROM book_authors ba
                      WHERE ba.book_id = b.id AND ba.author_id IN (
                        SELECT author_id FROM book_authors WHERE book_id = $1))
        )
      ORDER BY shared_subjects DESC, b.available_count DESC, b.title ASC
      LIMIT $2`,
    [bookId, limit],
  );
}

export async function getCatalogueStats(): Promise<{
  works: number;
  copies: number;
  members: number;
  liveHolds: number;
  onLoan: number;
}> {
  const row = await queryOne<{
    works: number;
    copies: number;
    members: number;
    live_holds: number;
    on_loan: number;
  }>(
    `SELECT
       (SELECT count(*)::int FROM books WHERE archived_at IS NULL) AS works,
       (SELECT count(*)::int FROM catalogue_entries) AS copies,
       (SELECT count(*)::int FROM users WHERE status = 'ACTIVE') AS members,
       (SELECT count(*)::int FROM holds WHERE status IN ('QUEUED','READY')) AS live_holds,
       (SELECT count(*)::int FROM loans WHERE returned_at IS NULL) AS on_loan`,
  );
  return {
    works: row?.works ?? 0,
    copies: row?.copies ?? 0,
    members: row?.members ?? 0,
    liveHolds: row?.live_holds ?? 0,
    onLoan: row?.on_loan ?? 0,
  };
}

export async function getNewArrivals(limit = 6): Promise<BookCard[]> {
  return query<BookCard>(
    `SELECT ${BOOK_FIELDS}
       FROM books b
      WHERE b.archived_at IS NULL
      ORDER BY b.created_at DESC, b.id DESC
      LIMIT $1`,
    [limit],
  );
}

export async function getAvailableNow(limit = 6): Promise<BookCard[]> {
  return query<BookCard>(
    `SELECT ${BOOK_FIELDS}
       FROM books b
      WHERE b.archived_at IS NULL AND b.available_count > 0
      ORDER BY b.available_count DESC, b.title ASC
      LIMIT $1`,
    [limit],
  );
}

export async function getPopularBooks(limit = 6): Promise<BookCard[]> {
  return query<BookCard>(
    `SELECT ${BOOK_FIELDS},
            (SELECT count(*)::int FROM loans l
               JOIN catalogue_entries ce ON ce.id = l.entry_id
               JOIN editions e ON e.id = ce.edition_id
              WHERE e.book_id = b.id AND l.issued_at > now() - interval '90 days') AS loan_count
       FROM books b
      WHERE b.archived_at IS NULL
      ORDER BY loan_count DESC, b.available_count DESC, b.title ASC
      LIMIT $1`,
    [limit],
  );
}
