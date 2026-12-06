import { q, q1, query, withTransaction } from "@/lib/db";
import type { Actor } from "@/lib/authz";
import { conflictError, forbiddenError, notFoundError } from "@/lib/errors";
import type { PoolClient } from "pg";
import { enqueueEmail, holdReadyMessage } from "@/server/email-outbox";

export interface HoldSummary {
  id: number;
  book_id: number;
  book_title: string;
  cover_url: string | null;
  status: "QUEUED" | "READY";
  queue_seq: number;
  position: number;
  queue_length: number;
  placed_at: string;
  expires_at: string | null;
  pickup_barcode: string | null;
}

export interface Promotion {
  holdId: number;
  userId: number;
  bookId: number;
  bookTitle: string;
  copyId: number;
  barcode: string;
}

async function positionOf(client: PoolClient, bookId: number, seq: number): Promise<number> {
  const row = await q1<{ position: number }>(
    client,
    `SELECT count(*)::int AS position
       FROM holds
      WHERE book_id = $1 AND status IN ('QUEUED','READY') AND queue_seq <= $2`,
    [bookId, seq],
  );
  return row?.position ?? 1;
}

async function queueLength(client: PoolClient, bookId: number): Promise<number> {
  const row = await q1<{ length: number }>(
    client,
    `SELECT count(*)::int AS length FROM holds
      WHERE book_id = $1 AND status IN ('QUEUED','READY')`,
    [bookId],
  );
  return row?.length ?? 0;
}

/**
 * Reserve an available copy for the head of a book's queue. Runs inside the
 * caller's transaction and recomputes the head under the book lock, so an
 * expiry sweep racing a return cannot promote out of order.
 */
export async function promoteNext(
  client: PoolClient,
  bookId: number,
): Promise<Promotion | null> {
  const book = await q1<{ id: number; title: string }>(
    client,
    `SELECT id, title FROM books WHERE id = $1 FOR UPDATE`,
    [bookId],
  );
  if (!book) return null;

  const copy = await q1<{ id: number; barcode: string }>(
    client,
    `SELECT ce.id, ce.barcode
       FROM catalogue_entries ce
       JOIN editions e ON e.id = ce.edition_id
      WHERE e.book_id = $1 AND ce.status = 'AVAILABLE'
      ORDER BY ce.id
      LIMIT 1
      FOR UPDATE OF ce`,
    [bookId],
  );
  if (!copy) return null;

  const head = await q1<{
    id: number;
    user_id: number;
    queue_seq: number;
    user_email: string;
    user_name: string;
  }>(
    client,
    `SELECT h.id, h.user_id, h.queue_seq, u.email AS user_email, u.full_name AS user_name
       FROM holds h
       JOIN users u ON u.id = h.user_id
      WHERE h.book_id = $1 AND h.status = 'QUEUED'
      ORDER BY h.queue_seq
      LIMIT 1
      FOR UPDATE OF h`,
    [bookId],
  );
  if (!head) return null;

  const ready = await q1<{ expires_at: string }>(
    client,
    `UPDATE holds
        SET status = 'READY', notified_at = now(),
            expires_at = now() + interval '72 hours'
      WHERE id = $1
      RETURNING expires_at`,
    [head.id],
  );

  await q(
    client,
    `UPDATE catalogue_entries
        SET status = 'RESERVED', reserved_hold_id = $2
      WHERE id = $1`,
    [copy.id, head.id],
  );

  await q(
    client,
    `INSERT INTO notifications (user_id, topic, payload)
     VALUES ($1, 'hold.ready', $2)`,
    [
      head.user_id,
      JSON.stringify({ bookId, holdId: head.id, copyId: copy.id, title: book.title }),
    ],
  );

  await enqueueEmail(
    client,
    holdReadyMessage({
      email: head.user_email,
      name: head.user_name,
      bookId,
      bookTitle: book.title,
      holdId: head.id,
      expiresAt: ready?.expires_at ?? null,
      pickupBarcode: copy.barcode,
    }),
  );

  return {
    holdId: head.id,
    userId: head.user_id,
    bookId,
    bookTitle: book.title,
    copyId: copy.id,
    barcode: copy.barcode,
  };
}

export async function placeHold(
  actor: Actor,
  bookId: number,
): Promise<{ holdId: number; position: number; queueLength: number }> {
  return withTransaction(async (client) => {
    const book = await q1<{
      id: number;
      title: string;
      available_count: number;
      archived_at: string | null;
    }>(
      client,
      `SELECT id, title, available_count, archived_at
         FROM books WHERE id = $1 FOR UPDATE`,
      [bookId],
    );

    if (!book) throw notFoundError("That book is not in the catalogue.");
    if (book.archived_at) {
      throw conflictError("BOOK_WITHDRAWN", "This title has been withdrawn from the catalogue.");
    }
    if (book.available_count > 0) {
      throw conflictError(
        "BOOK_AVAILABLE",
        "A copy is available — borrow it from the circulation desk rather than joining the queue.",
        { bookId },
      );
    }

    const existing = await q1<{ id: number; queue_seq: number; status: string }>(
      client,
      `SELECT id, queue_seq, status FROM holds
        WHERE book_id = $1 AND user_id = $2 AND status IN ('QUEUED','READY')
        LIMIT 1`,
      [bookId, actor.id],
    );

    if (existing) {
      const position = await positionOf(client, bookId, existing.queue_seq);
      throw conflictError(
        "HOLD_EXISTS",
        `You are already in this queue at position ${position}.`,
        { holdId: existing.id, position },
      );
    }

    const next = await q1<{ max: number }>(
      client,
      `SELECT coalesce(max(queue_seq), 0)::int AS max FROM holds WHERE book_id = $1`,
      [bookId],
    );
    const seq = (next?.max ?? 0) + 1;

    const hold = await q1<{ id: number }>(
      client,
      `INSERT INTO holds (book_id, user_id, queue_seq, status)
       VALUES ($1, $2, $3, 'QUEUED') RETURNING id`,
      [bookId, actor.id, seq],
    );
    if (!hold) throw new Error("Hold insert failed");

    const position = await positionOf(client, bookId, seq);
    const length = await queueLength(client, bookId);

    await q(
      client,
      `INSERT INTO notifications (user_id, topic, payload)
       VALUES ($1, 'hold.placed', $2)`,
      [actor.id, JSON.stringify({ bookId, holdId: hold.id, position, title: book.title })],
    );

    return { holdId: hold.id, position, queueLength: length };
  });
}

export interface Reservation {
  holdId: number;
  bookId: number;
  bookTitle: string;
  copyId: number;
  barcode: string;
  expiresAt: string;
}

/**
 * Reserve a shelf copy for the signed-in reader and return the physical copy
 * barcode. The barcode is the pickup token the librarian scans at the desk.
 */
export async function borrowNow(actor: Actor, bookId: number): Promise<Reservation> {
  return withTransaction(async (client) => {
    const book = await q1<{
      id: number;
      title: string;
      archived_at: string | null;
    }>(
      client,
      `SELECT id, title, archived_at FROM books WHERE id = $1 FOR UPDATE`,
      [bookId],
    );

    if (!book) throw notFoundError("That book is not in the catalogue.");
    if (book.archived_at) {
      throw conflictError("BOOK_WITHDRAWN", "This title has been withdrawn from the catalogue.");
    }

    const existing = await q1<{
      id: number;
      status: "QUEUED" | "READY";
      queue_seq: number;
      expires_at: string | null;
    }>(
      client,
      `SELECT id, status, queue_seq, expires_at
         FROM holds
        WHERE book_id = $1 AND user_id = $2 AND status IN ('QUEUED','READY')
        LIMIT 1`,
      [bookId, actor.id],
    );

    if (existing) {
      if (existing.status === "READY") {
        const copy = await q1<{ id: number; barcode: string }>(
          client,
          `SELECT id, barcode FROM catalogue_entries
            WHERE reserved_hold_id = $1 LIMIT 1`,
          [existing.id],
        );
        if (copy) {
          return {
            holdId: existing.id,
            bookId,
            bookTitle: book.title,
            copyId: copy.id,
            barcode: copy.barcode,
            expiresAt: existing.expires_at ?? "",
          };
        }
      }
      const position = await positionOf(client, bookId, existing.queue_seq);
      throw conflictError(
        "HOLD_EXISTS",
        `You are already in this queue at position ${position}. We will email you when a copy is ready.`,
        { holdId: existing.id, position },
      );
    }

    const activeLoan = await q1<{ id: number }>(
      client,
      `SELECT l.id
         FROM loans l
         JOIN catalogue_entries ce ON ce.id = l.entry_id
         JOIN editions e ON e.id = ce.edition_id
        WHERE e.book_id = $1 AND l.user_id = $2 AND l.returned_at IS NULL
        LIMIT 1`,
      [bookId, actor.id],
    );
    if (activeLoan) {
      throw conflictError("ALREADY_BORROWED", "You already have a copy of this title on loan.");
    }

    const queued = await q1<{ count: number }>(
      client,
      `SELECT count(*)::int AS count FROM holds
        WHERE book_id = $1 AND status = 'QUEUED'`,
      [bookId],
    );
    if ((queued?.count ?? 0) > 0) {
      // Give existing queue members first claim on any shelf copy before a
      // direct borrow can reserve one.
      await promoteNext(client, bookId);
    }

    const copy = await q1<{ id: number; barcode: string }>(
      client,
      `SELECT ce.id, ce.barcode
         FROM catalogue_entries ce
         JOIN editions e ON e.id = ce.edition_id
        WHERE e.book_id = $1 AND ce.status = 'AVAILABLE'
        ORDER BY ce.id
        LIMIT 1
        FOR UPDATE OF ce`,
      [bookId],
    );
    if (!copy) {
      throw conflictError(
        "NO_COPY_AVAILABLE",
        "Every copy is out right now. Place a hold to join the queue.",
      );
    }

    const next = await q1<{ max: number }>(
      client,
      `SELECT coalesce(max(queue_seq), 0)::int AS max FROM holds WHERE book_id = $1`,
      [bookId],
    );
    const seq = (next?.max ?? 0) + 1;

    const hold = await q1<{ id: number; expires_at: string }>(
      client,
      `INSERT INTO holds
         (book_id, user_id, queue_seq, status, notified_at, expires_at)
       VALUES ($1, $2, $3, 'READY', now(), now() + interval '72 hours')
       RETURNING id, expires_at`,
      [bookId, actor.id, seq],
    );
    if (!hold) throw new Error("Reservation insert failed");

    await q(
      client,
      `UPDATE catalogue_entries
          SET status = 'RESERVED', reserved_hold_id = $2
        WHERE id = $1`,
      [copy.id, hold.id],
    );

    await q(
      client,
      `INSERT INTO notifications (user_id, topic, payload)
       VALUES ($1, 'hold.ready', $2)`,
      [
        actor.id,
        JSON.stringify({
          bookId,
          holdId: hold.id,
          copyId: copy.id,
          barcode: copy.barcode,
          title: book.title,
        }),
      ],
    );

    await enqueueEmail(
      client,
      holdReadyMessage({
        email: actor.email,
        name: actor.name,
        bookId,
        bookTitle: book.title,
        holdId: hold.id,
        expiresAt: hold.expires_at,
        pickupBarcode: copy.barcode,
      }),
    );

    return {
      holdId: hold.id,
      bookId,
      bookTitle: book.title,
      copyId: copy.id,
      barcode: copy.barcode,
      expiresAt: hold.expires_at,
    };
  });
}

export async function cancelHold(
  actor: Actor,
  holdId: number,
): Promise<{ cancelled: boolean; promoted: Promotion | null }> {
  return withTransaction(async (client) => {
    // Read without a lock to discover the book, then take the book lock
    // first. Every writer for a title uses this order, so promotion and
    // cancellation cannot deadlock on each other.
    const snapshot = await q1<{
      book_id: number;
      user_id: number;
      status: "QUEUED" | "READY" | "FULFILLED" | "CANCELLED" | "EXPIRED";
    }>(
      client,
      `SELECT book_id, user_id, status FROM holds WHERE id = $1`,
      [holdId],
    );

    if (!snapshot) throw notFoundError("That hold no longer exists.");
    if (snapshot.user_id !== actor.id && actor.role !== "LIBRARIAN") {
      throw forbiddenError("You can only cancel your own holds.");
    }
    if (snapshot.status !== "QUEUED" && snapshot.status !== "READY") {
      return { cancelled: false, promoted: null };
    }

    await q(client, `SELECT id FROM books WHERE id = $1 FOR UPDATE`, [snapshot.book_id]);

    const hold = await q1<{
      id: number;
      book_id: number;
      user_id: number;
      status: "QUEUED" | "READY" | "FULFILLED" | "CANCELLED" | "EXPIRED";
    }>(
      client,
      `SELECT id, book_id, user_id, status FROM holds WHERE id = $1 FOR UPDATE`,
      [holdId],
    );

    if (!hold) throw notFoundError("That hold no longer exists.");
    if (hold.status !== "QUEUED" && hold.status !== "READY") {
      return { cancelled: false, promoted: null };
    }

    let releasedCopy = false;
    let promoted: Promotion | null = null;

    if (hold.status === "READY") {
      const copy = await q1<{ id: number }>(
        client,
        `SELECT id FROM catalogue_entries WHERE reserved_hold_id = $1 FOR UPDATE`,
        [holdId],
      );
      if (copy) {
        await q(
          client,
          `UPDATE catalogue_entries SET status = 'AVAILABLE', reserved_hold_id = NULL WHERE id = $1`,
          [copy.id],
        );
        releasedCopy = true;
      }
    }

    await q(
      client,
      `UPDATE holds SET status = 'CANCELLED', closed_at = now() WHERE id = $1`,
      [holdId],
    );

    if (releasedCopy) {
      promoted = await promoteNext(client, hold.book_id);
    }

    return { cancelled: true, promoted };
  });
}

export async function getActiveHolds(userId: number): Promise<HoldSummary[]> {
  return query<HoldSummary>(
    `SELECT h.id, h.book_id, b.title AS book_title, b.cover_url,
            h.status, h.queue_seq, h.placed_at, h.expires_at,
            (SELECT count(*)::int FROM holds h2
              WHERE h2.book_id = h.book_id AND h2.status IN ('QUEUED','READY')
                AND h2.queue_seq <= h.queue_seq) AS position,
            (SELECT count(*)::int FROM holds h2
              WHERE h2.book_id = h.book_id AND h2.status IN ('QUEUED','READY')) AS queue_length,
            (SELECT ce.barcode FROM catalogue_entries ce
              WHERE ce.reserved_hold_id = h.id LIMIT 1) AS pickup_barcode
       FROM holds h
       JOIN books b ON b.id = h.book_id
      WHERE h.user_id = $1 AND h.status IN ('QUEUED','READY')
      ORDER BY CASE h.status WHEN 'READY' THEN 0 ELSE 1 END, h.queue_seq`,
    [userId],
  );
}

export interface RecentHold {
  id: number;
  book_id: number;
  book_title: string;
  member_name: string;
  member_email: string;
  status: "QUEUED" | "READY";
  queue_seq: number;
  placed_at: string;
  position: number;
  queue_length: number;
  pickup_barcode: string | null;
  expires_at: string | null;
}

export async function getRecentHolds(limit = 8): Promise<RecentHold[]> {
  return query<RecentHold>(
    `SELECT h.id, h.book_id, b.title AS book_title,
            u.full_name AS member_name, u.email AS member_email,
            h.status, h.queue_seq, h.placed_at, h.expires_at,
            (SELECT count(*)::int FROM holds h2
              WHERE h2.book_id = h.book_id AND h2.status IN ('QUEUED','READY')
                AND h2.queue_seq <= h.queue_seq) AS position,
            (SELECT count(*)::int FROM holds h2
              WHERE h2.book_id = h.book_id AND h2.status IN ('QUEUED','READY')) AS queue_length,
            (SELECT ce.barcode FROM catalogue_entries ce
              WHERE ce.reserved_hold_id = h.id LIMIT 1) AS pickup_barcode
       FROM holds h
       JOIN books b ON b.id = h.book_id
       JOIN users u ON u.id = h.user_id
      WHERE h.status IN ('QUEUED','READY')
      ORDER BY h.placed_at DESC, h.id DESC
      LIMIT $1`,
    [limit],
  );
}

export interface ExpiryResult {
  expired: number;
  promoted: number;
}

export async function runExpirySweep(actor: Actor): Promise<ExpiryResult> {
  return withTransaction(async (client) => {
    // Candidate ids are read without locks; each candidate is then processed
    // under the book lock and re-checked. A second worker sees a terminal
    // status and changes nothing, so the sweep stays idempotent without
    // taking hold locks before the book lock.
    const candidates = await q<{ id: number; book_id: number }>(
      client,
      `SELECT id, book_id
         FROM holds
        WHERE status = 'READY' AND expires_at IS NOT NULL AND expires_at < now()
        ORDER BY expires_at
        LIMIT 500`,
    );

    let expired = 0;
    let promoted = 0;

    for (const candidate of candidates) {
      await q(client, `SELECT id FROM books WHERE id = $1 FOR UPDATE`, [candidate.book_id]);

      const hold = await q1<{ id: number; book_id: number; status: string; expired: boolean }>(
        client,
        `SELECT id, book_id, status, (expires_at < now()) AS expired
           FROM holds WHERE id = $1 FOR UPDATE`,
        [candidate.id],
      );
      if (!hold || hold.status !== "READY" || !hold.expired) continue;

      const copy = await q1<{ id: number }>(
        client,
        `SELECT id FROM catalogue_entries WHERE reserved_hold_id = $1 FOR UPDATE`,
        [hold.id],
      );

      await q(
        client,
        `UPDATE holds SET status = 'EXPIRED', closed_at = now() WHERE id = $1`,
        [hold.id],
      );

      if (copy) {
        await q(
          client,
          `UPDATE catalogue_entries SET status = 'AVAILABLE', reserved_hold_id = NULL WHERE id = $1`,
          [copy.id],
        );
      }

      const promotion = await promoteNext(client, hold.book_id);
      if (promotion) promoted += 1;
      expired += 1;
    }

    if (expired > 0) {
      await q(
        client,
        `INSERT INTO audit_log (actor_id, action, target_type, target_id, detail)
         VALUES ($1, 'HOLDS_EXPIRED', 'holds', NULL, $2)`,
        [actor.id, JSON.stringify({ expired, promoted })],
      );
    }

    return { expired, promoted };
  });
}
