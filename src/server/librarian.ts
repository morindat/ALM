import { q, q1, query, queryOne, withTransaction } from "@/lib/db";
import type { Actor } from "@/lib/authz";
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from "@/lib/errors";
import { writeAudit } from "@/server/audit";
import { promoteNext } from "@/server/holds";
import { lockBookThenCopy } from "@/server/circulation";

export interface CreateBookInput {
  title: string;
  subtitle?: string;
  authors: string;
  subjects: string;
  year?: number | null;
  language?: string;
  publisher?: string;
  isbn13?: string;
  pages?: number | null;
  copies: number;
  callNo?: string;
  location?: string;
}

function isValidIsbn13(value: string): boolean {
  if (!/^[0-9]{13}$/.test(value)) return false;
  const sum = value
    .slice(0, 12)
    .split("")
    .reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === Number(value[12]);
}

function splitList(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

export async function createBook(
  actor: Actor,
  input: CreateBookInput,
): Promise<{ bookId: number; barcodes: string[] }> {
  if (actor.role !== "LIBRARIAN") throw forbiddenError("Only librarians can edit the catalogue.");

  const title = input.title.trim();
  if (title.length === 0 || title.length > 400) {
    throw validationError("A title must be between 1 and 400 characters.");
  }
  const authorNames = splitList(input.authors);
  if (authorNames.length === 0) throw validationError("Enter at least one author.");
  const subjectNames = splitList(input.subjects);
  if (subjectNames.length === 0) throw validationError("Enter at least one subject.");

  const year = input.year ?? null;
  if (year != null && (year < 1400 || year > 2100)) {
    throw validationError("Publication year must be between 1400 and 2100.");
  }
  if (input.pages != null && (input.pages < 1 || input.pages > 20000)) {
    throw validationError("Pages must be a positive number.");
  }
  if (!Number.isInteger(input.copies) || input.copies < 1 || input.copies > 20) {
    throw validationError("Copies must be between 1 and 20.");
  }

  const isbn = input.isbn13?.replace(/[^0-9Xx]/g, "") || null;
  if (isbn && !isValidIsbn13(isbn)) {
    throw validationError("That ISBN-13 is not valid — check the check digit.");
  }

  return withTransaction(async (client) => {
    if (isbn) {
      const duplicate = await q1<{ book_id: number; title: string }>(
        client,
        `SELECT e.book_id, b.title
           FROM editions e JOIN books b ON b.id = e.book_id
          WHERE e.isbn13 = $1`,
        [isbn],
      );
      if (duplicate) {
        throw conflictError(
          "ISBN_DUPLICATE",
          `ISBN ${isbn} is already catalogued as “${duplicate.title}”.`,
          { bookId: duplicate.book_id },
        );
      }
    }

    const book = await q1<{ id: number }>(
      client,
      `INSERT INTO books (title, subtitle, pub_year, language)
       VALUES ($1,$2,$3,$4) RETURNING id`,
      [title, input.subtitle?.trim() || null, year, input.language?.trim() || "en"],
    );
    if (!book) throw new Error("Book insert failed");

    for (let index = 0; index < authorNames.length; index += 1) {
      const author = await q1<{ id: number }>(
        client,
        `INSERT INTO authors (name) VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [authorNames[index]],
      );
      await q(
        client,
        `INSERT INTO book_authors (book_id, author_id, author_order) VALUES ($1,$2,$3)`,
        [book.id, author?.id, index + 1],
      );
    }

    for (const subjectName of subjectNames) {
      const subject = await q1<{ id: number }>(
        client,
        `INSERT INTO subjects (name) VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [subjectName],
      );
      await q(
        client,
        `INSERT INTO book_subjects (book_id, subject_id) VALUES ($1,$2)`,
        [book.id, subject?.id],
      );
    }

    let publisherId: number | null = null;
    if (input.publisher?.trim()) {
      const publisher = await q1<{ id: number }>(
        client,
        `INSERT INTO publishers (name) VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [input.publisher.trim()],
      );
      publisherId = publisher?.id ?? null;
    }

    const edition = await q1<{ id: number }>(
      client,
      `INSERT INTO editions (book_id, publisher_id, isbn13, year, pages, format, edition_statement)
       VALUES ($1,$2,$3,$4,$5,'paperback','First edition') RETURNING id`,
      [book.id, publisherId, isbn, year, input.pages ?? null],
    );
    if (!edition) throw new Error("Edition insert failed");

    const barcodes: string[] = [];
    for (let index = 0; index < input.copies; index += 1) {
      const barcode = `ASH-${String(book.id).padStart(5, "0")}-${String(index + 1).padStart(2, "0")}`;
      await q(
        client,
        `INSERT INTO catalogue_entries (edition_id, barcode, call_no, location)
         VALUES ($1,$2,$3,$4)`,
        [
          edition.id,
          barcode,
          input.callNo?.trim() || null,
          input.location?.trim() || "Reading Room",
        ],
      );
      barcodes.push(barcode);
    }

    await writeAudit(client, actor.id, "CATALOGUE_ENTRY_CREATED", "book", book.id, {
      title,
      authors: authorNames,
      subjects: subjectNames,
      isbn,
      copies: input.copies,
    });

    return { bookId: book.id, barcodes };
  });
}

export interface CatalogueRow {
  id: number;
  title: string;
  pub_year: number | null;
  archived_at: string | null;
  available_count: number;
  copy_count: number;
  authors: string | null;
  subjects: string[];
}

export async function getCatalogueRows(qFilter?: string): Promise<CatalogueRow[]> {
  const filter = qFilter?.trim() ? `%${qFilter.trim()}%` : null;
  return query<CatalogueRow>(
    `SELECT b.id, b.title, b.pub_year, b.archived_at, b.available_count,
            (SELECT count(*)::int FROM catalogue_entries ce
               JOIN editions e ON e.id = ce.edition_id WHERE e.book_id = b.id) AS copy_count,
            (SELECT string_agg(a.name, ', ' ORDER BY ba.author_order)
               FROM book_authors ba JOIN authors a ON a.id = ba.author_id
              WHERE ba.book_id = b.id) AS authors,
            (SELECT coalesce(array_agg(s.name::text ORDER BY s.name), '{}'::text[])
               FROM book_subjects bs JOIN subjects s ON s.id = bs.subject_id
              WHERE bs.book_id = b.id) AS subjects
       FROM books b
      WHERE ($1::text IS NULL OR b.title ILIKE $1)
      ORDER BY b.id DESC
      LIMIT 200`,
    [filter],
  );
}

export interface CopyRow {
  id: number;
  barcode: string;
  status: string;
  call_no: string | null;
  location: string | null;
  format: string;
  isbn13: string | null;
}

export async function getCopiesForBook(bookId: number): Promise<CopyRow[]> {
  return query<CopyRow>(
    `SELECT ce.id, ce.barcode, ce.status, ce.call_no, ce.location,
            e.format, e.isbn13::text AS isbn13
       FROM catalogue_entries ce
       JOIN editions e ON e.id = ce.edition_id
      WHERE e.book_id = $1
      ORDER BY ce.id`,
    [bookId],
  );
}

export async function withdrawCopy(actor: Actor, barcode: string): Promise<void> {
  if (actor.role !== "LIBRARIAN") throw forbiddenError("Only librarians can withdraw copies.");

  await withTransaction(async (client) => {
    const copy = await lockBookThenCopy(client, barcode);
    if (!copy) throw notFoundError(`No copy with barcode “${barcode.trim()}” was found.`);
    if (copy.status === "ON_LOAN") {
      throw conflictError("CONFLICT", "That copy is on loan and cannot be withdrawn yet.");
    }
    if (copy.status === "WITHDRAWN") return;

    if (copy.reserved_hold_id) {
      await q(
        client,
        `UPDATE holds SET status = 'CANCELLED', closed_at = now() WHERE id = $1`,
        [copy.reserved_hold_id],
      );
    }

    await q(
      client,
      `UPDATE catalogue_entries
          SET status = 'WITHDRAWN', reserved_hold_id = NULL
        WHERE id = $1`,
      [copy.id],
    );

    if (copy.reserved_hold_id) {
      await promoteNext(client, copy.book_id);
    }

    await writeAudit(client, actor.id, "COPY_WITHDRAWN", "catalogue_entry", copy.id, {
      barcode,
    });
  });
}

export async function archiveBook(actor: Actor, bookId: number): Promise<void> {
  if (actor.role !== "LIBRARIAN") throw forbiddenError("Only librarians can archive works.");

  await withTransaction(async (client) => {
    const book = await q1<{ id: number; title: string; archived_at: string | null }>(
      client,
      `SELECT id, title, archived_at FROM books WHERE id = $1 FOR UPDATE`,
      [bookId],
    );
    if (!book) throw notFoundError("That work does not exist.");
    if (book.archived_at) return;

    const openLoans = await q1<{ count: number }>(
      client,
      `SELECT count(*)::int AS count
         FROM loans l
         JOIN catalogue_entries ce ON ce.id = l.entry_id
         JOIN editions e ON e.id = ce.edition_id
        WHERE e.book_id = $1 AND l.returned_at IS NULL`,
      [bookId],
    );
    if ((openLoans?.count ?? 0) > 0) {
      throw conflictError(
        "CONFLICT",
        "Copies of this work are still on loan. Archive it once they are returned.",
        { openLoans: openLoans?.count },
      );
    }

    const liveHolds = await q1<{ count: number }>(
      client,
      `SELECT count(*)::int AS count FROM holds
        WHERE book_id = $1 AND status IN ('QUEUED','READY')`,
      [bookId],
    );
    if ((liveHolds?.count ?? 0) > 0) {
      throw conflictError(
        "CONFLICT",
        "Readers are still waiting for this work. Cancel the queue before archiving.",
        { liveHolds: liveHolds?.count },
      );
    }

    await q(
      client,
      `UPDATE catalogue_entries SET status = 'WITHDRAWN', reserved_hold_id = NULL
        WHERE edition_id IN (SELECT id FROM editions WHERE book_id = $1)`,
      [bookId],
    );
    await q(client, `UPDATE books SET archived_at = now() WHERE id = $1`, [bookId]);

    await writeAudit(client, actor.id, "BOOK_ARCHIVED", "book", bookId, {
      title: book.title,
      liveHolds: liveHolds?.count ?? 0,
    });
  });
}

export interface UpdateBookInput {
  title: string;
  subtitle?: string;
  description?: string;
  authors: string;
  subjects: string;
  year?: number | null;
  language?: string;
}

export async function updateBook(
  actor: Actor,
  bookId: number,
  input: UpdateBookInput,
): Promise<void> {
  if (actor.role !== "LIBRARIAN") throw forbiddenError("Only librarians can edit the catalogue.");

  const title = input.title.trim();
  if (title.length === 0 || title.length > 400) {
    throw validationError("A title must be between 1 and 400 characters.");
  }
  const authorNames = splitList(input.authors);
  if (authorNames.length === 0) throw validationError("Enter at least one author.");
  const subjectNames = splitList(input.subjects);
  if (subjectNames.length === 0) throw validationError("Enter at least one subject.");
  if (
    input.year != null &&
    (!Number.isInteger(input.year) || input.year < 1400 || input.year > 2100)
  ) {
    throw validationError("Publication year must be between 1400 and 2100.");
  }
  if ((input.description?.length ?? 0) > 5000) {
    throw validationError("A description cannot exceed 5,000 characters.");
  }

  await withTransaction(async (client) => {
    const before = await q1<{
      id: number;
      title: string;
      pub_year: number | null;
      archived_at: string | null;
    }>(
      client,
      `SELECT id, title, pub_year, archived_at FROM books WHERE id = $1 FOR UPDATE`,
      [bookId],
    );
    if (!before) throw notFoundError("That work does not exist.");
    if (before.archived_at) {
      throw conflictError("CONFLICT", "Archived works cannot be edited. Restore is not supported yet.");
    }

    await q(
      client,
      `UPDATE books
          SET title = $2, subtitle = $3, description = $4, pub_year = $5, language = $6
        WHERE id = $1`,
      [
        bookId,
        title,
        input.subtitle?.trim() || null,
        input.description?.trim() || null,
        input.year ?? null,
        input.language?.trim() || "en",
      ],
    );

    await q(client, `DELETE FROM book_authors WHERE book_id = $1`, [bookId]);
    for (let index = 0; index < authorNames.length; index += 1) {
      const author = await q1<{ id: number }>(
        client,
        `INSERT INTO authors (name) VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [authorNames[index]],
      );
      await q(
        client,
        `INSERT INTO book_authors (book_id, author_id, author_order) VALUES ($1,$2,$3)`,
        [bookId, author?.id, index + 1],
      );
    }

    await q(client, `DELETE FROM book_subjects WHERE book_id = $1`, [bookId]);
    for (const subjectName of subjectNames) {
      const subject = await q1<{ id: number }>(
        client,
        `INSERT INTO subjects (name) VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [subjectName],
      );
      await q(
        client,
        `INSERT INTO book_subjects (book_id, subject_id) VALUES ($1,$2)`,
        [bookId, subject?.id],
      );
    }

    // Recompute the weighted text vector from the new title, authors and subjects.
    await q(client, `UPDATE books SET search_tsv = search_tsv WHERE id = $1`, [bookId]);

    await writeAudit(client, actor.id, "BOOK_UPDATED", "book", bookId, {
      before: { title: before.title, year: before.pub_year },
      after: { title, year: input.year ?? null, authors: authorNames, subjects: subjectNames },
    });
  });
}

export async function mergeWorks(
  actor: Actor,
  primaryId: number,
  duplicateId: number,
): Promise<{ primaryTitle: string; duplicateTitle: string }> {
  if (actor.role !== "LIBRARIAN") throw forbiddenError("Only librarians can merge works.");
  if (primaryId === duplicateId) {
    throw validationError("Primary and duplicate must be two different works.");
  }

  return withTransaction(async (client) => {
    const books = await q<{ id: number; title: string; archived_at: string | null }>(
      client,
      `SELECT id, title, archived_at FROM books
        WHERE id = ANY($1::bigint[])
        ORDER BY id
        FOR UPDATE`,
      [[primaryId, duplicateId]],
    );
    const primary = books.find((book) => book.id === primaryId);
    const duplicate = books.find((book) => book.id === duplicateId);
    if (!primary || !duplicate) throw notFoundError("One of those works does not exist.");
    if (primary.archived_at) {
      throw conflictError("CONFLICT", "The primary work is archived and cannot receive records.");
    }

    const liveHolds = await q1<{ count: number }>(
      client,
      `SELECT count(*)::int AS count FROM holds
        WHERE book_id = $1 AND status IN ('QUEUED','READY')`,
      [duplicateId],
    );
    if ((liveHolds?.count ?? 0) > 0) {
      throw conflictError(
        "CONFLICT",
        "The duplicate has a live hold queue. Resolve the queue before merging.",
        { liveHolds: liveHolds?.count },
      );
    }

    const openLoans = await q1<{ count: number }>(
      client,
      `SELECT count(*)::int AS count
         FROM loans l
         JOIN catalogue_entries ce ON ce.id = l.entry_id
         JOIN editions e ON e.id = ce.edition_id
        WHERE e.book_id = $1 AND l.returned_at IS NULL`,
      [duplicateId],
    );
    if ((openLoans?.count ?? 0) > 0) {
      throw conflictError(
        "CONFLICT",
        "The duplicate has copies on loan. Merge it once they are returned.",
        { openLoans: openLoans?.count },
      );
    }

    await q(
      client,
      `INSERT INTO book_authors (book_id, author_id, author_order)
       SELECT $1, author_id,
              ((SELECT coalesce(max(author_order), 0) FROM book_authors WHERE book_id = $1)
                + row_number() OVER (ORDER BY author_order))::smallint
         FROM book_authors WHERE book_id = $2
       ON CONFLICT DO NOTHING`,
      [primaryId, duplicateId],
    );
    await q(client, `DELETE FROM book_authors WHERE book_id = $1`, [duplicateId]);

    await q(
      client,
      `INSERT INTO book_subjects (book_id, subject_id)
       SELECT $1, subject_id FROM book_subjects WHERE book_id = $2
       ON CONFLICT DO NOTHING`,
      [primaryId, duplicateId],
    );
    await q(client, `DELETE FROM book_subjects WHERE book_id = $1`, [duplicateId]);

    await q(
      client,
      `DELETE FROM list_items di
        USING list_items pi
        WHERE di.book_id = $2 AND pi.book_id = $1 AND di.list_id = pi.list_id`,
      [primaryId, duplicateId],
    );
    await q(client, `UPDATE list_items SET book_id = $1 WHERE book_id = $2`, [
      primaryId,
      duplicateId,
    ]);

    await q(
      client,
      `DELETE FROM wishlist_items wi
        USING wishlist_items pi
        WHERE wi.book_id = $2 AND pi.book_id = $1 AND wi.user_id = pi.user_id`,
      [primaryId, duplicateId],
    );
    await q(client, `UPDATE wishlist_items SET book_id = $1 WHERE book_id = $2`, [
      primaryId,
      duplicateId,
    ]);

    await q(
      client,
      `DELETE FROM book_ratings dr
        USING book_ratings pr
        WHERE dr.book_id = $2 AND pr.book_id = $1 AND dr.user_id = pr.user_id`,
      [primaryId, duplicateId],
    );
    await q(client, `UPDATE book_ratings SET book_id = $1 WHERE book_id = $2`, [
      primaryId,
      duplicateId,
    ]);

    await q(client, `UPDATE editions SET book_id = $1 WHERE book_id = $2`, [
      primaryId,
      duplicateId,
    ]);

    await q(
      client,
      `UPDATE books b
          SET available_count = (
            SELECT count(*)
              FROM catalogue_entries ce
              JOIN editions e ON e.id = ce.edition_id
             WHERE e.book_id = b.id AND ce.status = 'AVAILABLE')
        WHERE b.id = ANY($1::bigint[])`,
      [[primaryId, duplicateId]],
    );
    await q(client, `UPDATE books SET search_tsv = search_tsv WHERE id = $1`, [primaryId]);
    await q(client, `UPDATE books SET archived_at = now() WHERE id = $1`, [duplicateId]);

    await writeAudit(client, actor.id, "WORKS_MERGED", "book", primaryId, {
      primary: { id: primaryId, title: primary.title },
      duplicate: { id: duplicateId, title: duplicate.title },
    });

    return { primaryTitle: primary.title, duplicateTitle: duplicate.title };
  });
}

export interface MemberSummary {
  id: number;
  email: string;
  full_name: string;
  role: string;
  status: string;
  active_loans: number;
  fines_paise: number;
}

export async function getMemberSummary(email: string): Promise<MemberSummary | null> {
  return queryOne<MemberSummary>(
    `SELECT u.id, u.email, u.full_name, u.role, u.status,
            (SELECT count(*)::int FROM loans l
              WHERE l.user_id = u.id AND l.returned_at IS NULL) AS active_loans,
            (SELECT coalesce(sum(l.fine_paise), 0)::int FROM loans l
              WHERE l.user_id = u.id AND l.returned_at IS NOT NULL
                AND l.fine_paid_at IS NULL) AS fines_paise
       FROM users u WHERE u.email = $1`,
    [email.trim().toLowerCase()],
  );
}
