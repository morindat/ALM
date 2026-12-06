import { q1, query, withTransaction } from "@/lib/db";
import type { Actor, UserRole } from "@/lib/authz";
import { notFoundError, validationError } from "@/lib/errors";
import { BOOK_FIELDS, type BookCard } from "@/server/catalogue";
import { getActiveHolds, type HoldSummary } from "@/server/holds";
import { getLoanHistory, getOpenLoans, type HistoryLoan, type OpenLoan } from "@/server/circulation";
import { getListsForUser, type ListSummary } from "@/server/lists";

export interface ProfileUser {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  department: string | null;
  avatar_url: string | null;
  created_at: string;
}

export interface ProfileData {
  user: ProfileUser;
  loans: OpenLoan[];
  holds: HoldSummary[];
  wishlist: BookCard[];
  history: HistoryLoan[];
  lists: ListSummary[];
}

export async function getProfile(userId: number): Promise<ProfileData | null> {
  const user = await query<ProfileUser>(
    `SELECT id, email, full_name, role, department, avatar_url, created_at
       FROM users WHERE id = $1`,
    [userId],
  ).then((rows) => rows[0] ?? null);
  if (!user) return null;

  const [loans, holds, wishlist, history, lists] = await Promise.all([
    getOpenLoans(userId),
    getActiveHolds(userId),
    getWishlist(userId),
    getLoanHistory(userId),
    getListsForUser(userId),
  ]);

  return { user, loans, holds, wishlist, history, lists };
}

export async function getWishlist(userId: number, limit = 30): Promise<BookCard[]> {
  return query<BookCard>(
    `SELECT ${BOOK_FIELDS}
       FROM wishlist_items w
       JOIN books b ON b.id = w.book_id
      WHERE w.user_id = $1 AND b.archived_at IS NULL
      ORDER BY w.created_at DESC
      LIMIT $2`,
    [userId, limit],
  );
}

export async function toggleWishlist(
  actor: Actor,
  bookId: number,
): Promise<{ wishlisted: boolean }> {
  return withTransaction(async (client) => {
    const book = await q1<{ id: number; archived_at: string | null }>(
      client,
      `SELECT id, archived_at FROM books WHERE id = $1`,
      [bookId],
    );
    if (!book || book.archived_at) throw notFoundError("That book is not available.");

    const existing = await q1<{ user_id: number }>(
      client,
      `SELECT user_id FROM wishlist_items WHERE user_id = $1 AND book_id = $2`,
      [actor.id, bookId],
    );
    if (existing) {
      await client.query(`DELETE FROM wishlist_items WHERE user_id = $1 AND book_id = $2`, [
        actor.id,
        bookId,
      ]);
      return { wishlisted: false };
    }

    await client.query(`INSERT INTO wishlist_items (user_id, book_id) VALUES ($1,$2)`, [
      actor.id,
      bookId,
    ]);
    return { wishlisted: true };
  });
}

export async function rateBook(
  actor: Actor,
  bookId: number,
  rating: number,
): Promise<void> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw validationError("A rating must be a whole number from 1 to 5.");
  }
  await query(
    `INSERT INTO book_ratings (user_id, book_id, rating)
     VALUES ($1,$2,$3)
     ON CONFLICT (user_id, book_id) DO UPDATE SET rating = EXCLUDED.rating`,
    [actor.id, bookId, rating],
  );
}

export interface NotificationRow {
  id: number;
  topic: string;
  payload: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
}

export async function getNotifications(userId: number, limit = 12): Promise<NotificationRow[]> {
  return query<NotificationRow>(
    `SELECT id, topic, payload, created_at, read_at
       FROM notifications WHERE user_id = $1
      ORDER BY created_at DESC LIMIT $2`,
    [userId, limit],
  );
}

export async function markNotificationsRead(userId: number): Promise<void> {
  await query(`UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL`, [
    userId,
  ]);
}
