import { q, q1, query, queryOne, withTransaction } from "@/lib/db";
import type { PoolClient } from "pg";
import type { Actor, UserRole } from "@/lib/authz";
import {
  conflictError,
  forbiddenError,
  notFoundError,
} from "@/lib/errors";
import { promoteNext } from "@/server/holds";
import { writeAudit } from "@/server/audit";
import { enqueueEmail, overdueMessage } from "@/server/email-outbox";

export interface LoanPolicy {
  role: UserRole;
  loan_days: number;
  max_loans: number;
  fine_paise_per_day: number;
  fine_threshold_paise: number;
}

export interface LoanReceipt {
  loanId: number;
  barcode: string;
  bookTitle: string;
  memberName: string;
  memberEmail: string;
  issuedAt: string;
  dueAt: string;
}

export interface ReturnReceipt {
  barcode: string;
  bookTitle: string;
  memberName: string | null;
  returnedAt: string | null;
  finePaise: number;
  overdueDays: number;
  idempotent: boolean;
  promoted: {
    memberName: string;
    bookTitle: string;
    expiresAt: string | null;
  } | null;
}

export interface OpenLoan {
  id: number;
  book_id: number;
  book_title: string;
  cover_url: string | null;
  barcode: string;
  issued_at: string;
  due_at: string;
  renewals: number;
  fine_paise: number;
}

export interface HistoryLoan {
  id: number;
  book_id: number;
  book_title: string;
  cover_url: string | null;
  issued_at: string;
  due_at: string;
  returned_at: string;
  fine_paise: number;
  renewals: number;
  rating: number | null;
}

export interface RecentLoan {
  id: number;
  book_title: string;
  member_name: string;
  member_email: string;
  barcode: string;
  issued_at: string;
  due_at: string;
  returned_at: string | null;
  fine_paise: number;
}

export async function getPolicy(
  role: UserRole,
  at: Date | string = new Date(),
): Promise<LoanPolicy | null> {
  return queryOne<LoanPolicy>(
    `SELECT role, loan_days, max_loans, fine_paise_per_day, fine_threshold_paise
       FROM loan_policies
      WHERE role = $1 AND effective_from <= $2
      ORDER BY effective_from DESC
      LIMIT 1`,
    [role, at],
  );
}

export interface LockedCopy {
  id: number;
  barcode: string;
  status: string;
  reserved_hold_id: number | null;
  book_id: number;
  book_title: string;
}

/**
 * Every circulation write takes the same locks in the same order:
 * books, catalogue_entries, loans, holds. The book row is locked first even
 * though the barcode identifies the copy, so a return and a promotion can
 * never hold the two rows in opposite orders.
 */
export async function lockBookThenCopy(
  client: PoolClient,
  barcode: string,
): Promise<LockedCopy | null> {
  const meta = await q1<{ book_id: number }>(
    client,
    `SELECT e.book_id
       FROM catalogue_entries ce
       JOIN editions e ON e.id = ce.edition_id
      WHERE ce.barcode = $1`,
    [barcode.trim()],
  );
  if (!meta) return null;

  await q(client, `SELECT id FROM books WHERE id = $1 FOR UPDATE`, [meta.book_id]);

  return q1<LockedCopy>(
    client,
    `SELECT ce.id, ce.barcode, ce.status, ce.reserved_hold_id,
            e.book_id, b.title AS book_title
       FROM catalogue_entries ce
       JOIN editions e ON e.id = ce.edition_id
       JOIN books b ON b.id = e.book_id
      WHERE ce.barcode = $1
      FOR UPDATE OF ce`,
    [barcode.trim()],
  );
}

export async function issueLoan(
  actor: Actor,
  memberEmail: string,
  barcode: string,
): Promise<LoanReceipt> {
  if (actor.role !== "LIBRARIAN") throw forbiddenError("Only librarians can issue loans.");

  return withTransaction(async (client) => {
    const copy = await lockBookThenCopy(client, barcode);
    if (!copy) throw notFoundError(`No copy with barcode “${barcode.trim()}” was found.`);

    const member = await q1<{
      id: number;
      email: string;
      full_name: string;
      role: UserRole;
      status: string;
    }>(
      client,
      `SELECT id, email, full_name, role, status FROM users WHERE email = $1`,
      [memberEmail.trim().toLowerCase()],
    );
    if (!member) throw notFoundError(`No member with email “${memberEmail.trim()}” was found.`);
    if (member.status !== "ACTIVE") {
      throw conflictError("CONFLICT", `${member.full_name}'s account is not active.`);
    }

    if (copy.status === "RESERVED") {
      const hold = await q1<{ id: number; user_id: number; expires_at: string | null }>(
        client,
        `SELECT id, user_id, expires_at FROM holds
          WHERE id = $1 AND status = 'READY'`,
        [copy.reserved_hold_id],
      );
      if (!hold || hold.user_id !== member.id) {
        throw conflictError(
          "HOLD_RESERVED",
          "That copy is reserved for another reader's hold and cannot be issued to this member.",
          { barcode: copy.barcode },
        );
      }
    } else if (copy.status !== "AVAILABLE") {
      throw conflictError(
        "COPY_NOT_AVAILABLE",
        `That copy is not available (status: ${copy.status.replaceAll("_", " ").toLowerCase()}).`,
        { barcode: copy.barcode, status: copy.status },
      );
    }

    const policy = await getPolicy(member.role);
    if (!policy) throw conflictError("CONFLICT", "No loan policy is configured for this role.");

    const active = await q1<{ count: number }>(
      client,
      `SELECT count(*)::int AS count FROM loans WHERE user_id = $1 AND returned_at IS NULL`,
      [member.id],
    );
    if ((active?.count ?? 0) >= policy.max_loans) {
      throw conflictError(
        "LOAN_LIMIT",
        `${member.full_name} already has ${active?.count} of ${policy.max_loans} loans out. Return one to borrow another.`,
        { activeLoans: active?.count, maxLoans: policy.max_loans },
      );
    }

    const fines = await q1<{ total: number }>(
      client,
      `SELECT coalesce(sum(fine_paise), 0)::int AS total
         FROM loans
        WHERE user_id = $1 AND returned_at IS NOT NULL AND fine_paid_at IS NULL`,
      [member.id],
    );
    if ((fines?.total ?? 0) > policy.fine_threshold_paise) {
      throw conflictError(
        "FINES_DUE",
        `Unpaid fines of ₹${Math.round((fines?.total ?? 0) / 100)} exceed the ₹${Math.round(
          policy.fine_threshold_paise / 100,
        )} threshold.`,
        { finesPaise: fines?.total, thresholdPaise: policy.fine_threshold_paise },
      );
    }

    const loan = await q1<{ id: number; issued_at: string; due_at: string }>(
      client,
      `INSERT INTO loans (entry_id, user_id, issued_by, due_at)
       VALUES ($1, $2, $3, now() + make_interval(days => $4))
       RETURNING id, issued_at, due_at`,
      [copy.id, member.id, actor.id, policy.loan_days],
    );
    if (!loan) throw new Error("Loan insert failed");

    await q(
      client,
      `UPDATE catalogue_entries
          SET status = 'ON_LOAN', reserved_hold_id = NULL
        WHERE id = $1`,
      [copy.id],
    );

    if (copy.status === "RESERVED" && copy.reserved_hold_id) {
      await q(
        client,
        `UPDATE holds SET status = 'FULFILLED', closed_at = now() WHERE id = $1`,
        [copy.reserved_hold_id],
      );
    }

    await writeAudit(client, actor.id, "LOAN_ISSUED", "loan", loan.id, {
      barcode: copy.barcode,
      bookId: copy.book_id,
      bookTitle: copy.book_title,
      memberId: member.id,
      memberEmail: member.email,
      dueAt: loan.due_at,
    });

    return {
      loanId: loan.id,
      barcode: copy.barcode,
      bookTitle: copy.book_title,
      memberName: member.full_name,
      memberEmail: member.email,
      issuedAt: loan.issued_at,
      dueAt: loan.due_at,
    };
  });
}

export async function returnLoan(actor: Actor, barcode: string): Promise<ReturnReceipt> {
  if (actor.role !== "LIBRARIAN") throw forbiddenError("Only librarians can receive returns.");

  return withTransaction(async (client) => {
    const copy = await lockBookThenCopy(client, barcode);
    if (!copy) throw notFoundError(`No copy with barcode “${barcode.trim()}” was found.`);

    const open = await q1<{
      id: number;
      user_id: number;
      issued_at: string;
      due_at: string;
      member_name: string;
      member_role: UserRole;
    }>(
      client,
      `SELECT l.id, l.user_id, l.issued_at, l.due_at,
              u.full_name AS member_name, u.role AS member_role
         FROM loans l JOIN users u ON u.id = l.user_id
        WHERE l.entry_id = $1 AND l.returned_at IS NULL
        FOR UPDATE OF l`,
      [copy.id],
    );

    if (!open) {
      const prior = await q1<{
        returned_at: string;
        member_name: string;
        fine_paise: number;
      }>(
        client,
        `SELECT l.returned_at, u.full_name AS member_name, l.fine_paise
           FROM loans l JOIN users u ON u.id = l.user_id
          WHERE l.entry_id = $1 AND l.returned_at IS NOT NULL
          ORDER BY l.returned_at DESC LIMIT 1`,
        [copy.id],
      );
      return {
        barcode: copy.barcode,
        bookTitle: copy.book_title,
        memberName: prior?.member_name ?? null,
        returnedAt: prior?.returned_at ?? null,
        finePaise: prior?.fine_paise ?? 0,
        overdueDays: 0,
        idempotent: true,
        promoted: null,
      };
    }

    const policyAtIssue = (await getPolicy(open.member_role, open.issued_at)) ?? (await getPolicy(open.member_role));
    const overdueDays = Math.max(
      0,
      Math.ceil((Date.now() - new Date(open.due_at).getTime()) / (24 * 60 * 60 * 1000)),
    );
    const finePaise = overdueDays * (policyAtIssue?.fine_paise_per_day ?? 0);

    await q(
      client,
      `UPDATE loans SET returned_at = now(), fine_paise = $2 WHERE id = $1`,
      [open.id, finePaise],
    );

    await q(
      client,
      `UPDATE catalogue_entries SET status = 'AVAILABLE', reserved_hold_id = NULL WHERE id = $1`,
      [copy.id],
    );

    const promotion = await promoteNext(client, copy.book_id);

    let promoted: ReturnReceipt["promoted"] = null;
    if (promotion) {
      const promotedRow = await q1<{ member_name: string; expires_at: string | null }>(
        client,
        `SELECT u.full_name AS member_name, h.expires_at
           FROM holds h JOIN users u ON u.id = h.user_id
          WHERE h.id = $1`,
        [promotion.holdId],
      );
      promoted = {
        memberName: promotedRow?.member_name ?? "the next reader",
        bookTitle: promotion.bookTitle,
        expiresAt: promotedRow?.expires_at ?? null,
      };
    }

    const returnedAt = new Date().toISOString();

    await writeAudit(client, actor.id, "LOAN_RETURNED", "loan", open.id, {
      barcode: copy.barcode,
      bookId: copy.book_id,
      bookTitle: copy.book_title,
      memberId: open.user_id,
      overdueDays,
      finePaise,
      promotedHoldId: promotion?.holdId ?? null,
    });

    return {
      barcode: copy.barcode,
      bookTitle: copy.book_title,
      memberName: open.member_name,
      returnedAt,
      finePaise,
      overdueDays,
      idempotent: false,
      promoted,
    };
  });
}

export async function renewLoan(
  actor: Actor,
  loanId: number,
): Promise<{ dueAt: string; renewals: number }> {
  return withTransaction(async (client) => {
    const loan = await q1<{
      id: number;
      user_id: number;
      book_id: number;
      book_title: string;
      due_at: string;
      renewals: number;
      returned_at: string | null;
      member_role: UserRole;
    }>(
      client,
      `SELECT l.id, l.user_id, e.book_id, b.title AS book_title, l.due_at, l.renewals,
              l.returned_at, u.role AS member_role
         FROM loans l
         JOIN catalogue_entries ce ON ce.id = l.entry_id
         JOIN editions e ON e.id = ce.edition_id
         JOIN books b ON b.id = e.book_id
         JOIN users u ON u.id = l.user_id
        WHERE l.id = $1
        FOR UPDATE OF l`,
      [loanId],
    );

    if (!loan) throw notFoundError("That loan does not exist.");
    if (loan.user_id !== actor.id && actor.role !== "LIBRARIAN") {
      throw forbiddenError("You can only renew your own loans.");
    }
    if (loan.returned_at) throw conflictError("CONFLICT", "That loan has already been returned.");
    if (new Date(loan.due_at).getTime() < Date.now()) {
      throw conflictError("OVERDUE", "Overdue loans cannot be renewed. Please return the book.");
    }
    if (loan.renewals >= 5) {
      throw conflictError("CONFLICT", "This loan has reached the renewal limit of 5.");
    }

    const pending = await q1<{ count: number }>(
      client,
      `SELECT count(*)::int AS count FROM holds
        WHERE book_id = $1 AND status IN ('QUEUED','READY')`,
      [loan.book_id],
    );
    if ((pending?.count ?? 0) > 0) {
      throw conflictError(
        "HOLDS_PENDING",
        "Someone is waiting for this title, so it cannot be renewed. Please return it by the due date.",
        { queueLength: pending?.count },
      );
    }

    const policy = await getPolicy(loan.member_role);
    if (!policy) throw conflictError("CONFLICT", "No loan policy is configured for this role.");

    const updated = await q1<{ due_at: string; renewals: number }>(
      client,
      `UPDATE loans
          SET due_at = due_at + make_interval(days => $2),
              renewals = renewals + 1
        WHERE id = $1
        RETURNING due_at, renewals`,
      [loan.id, policy.loan_days],
    );
    if (!updated) throw new Error("Renewal update failed");

    await writeAudit(client, actor.id, "LOAN_RENEWED", "loan", loan.id, {
      bookId: loan.book_id,
      dueAt: updated.due_at,
      renewals: updated.renewals,
    });

    return { dueAt: updated.due_at, renewals: updated.renewals };
  });
}

export interface FineSettlement {
  count: number;
  totalPaise: number;
}

export async function settleFines(
  actor: Actor,
  memberId: number,
): Promise<FineSettlement> {
  if (actor.role !== "LIBRARIAN") {
    throw forbiddenError("Only librarians can settle fines.");
  }

  return withTransaction(async (client) => {
    const settled = await q<{ fine_paise: number }>(
      client,
      `UPDATE loans
          SET fine_paid_at = now()
        WHERE user_id = $1
          AND returned_at IS NOT NULL
          AND fine_paid_at IS NULL
          AND fine_paise > 0
        RETURNING fine_paise`,
      [memberId],
    );
    const totalPaise = settled.reduce((sum, row) => sum + row.fine_paise, 0);

    await writeAudit(client, actor.id, "FINES_SETTLED", "member", memberId, {
      count: settled.length,
      totalPaise,
    });

    return { count: settled.length, totalPaise };
  });
}

export async function getOpenLoans(userId: number): Promise<OpenLoan[]> {
  return query<OpenLoan>(
    `SELECT l.id, e.book_id, b.title AS book_title, b.cover_url, ce.barcode,
            l.issued_at, l.due_at, l.renewals, l.fine_paise
       FROM loans l
       JOIN catalogue_entries ce ON ce.id = l.entry_id
       JOIN editions e ON e.id = ce.edition_id
       JOIN books b ON b.id = e.book_id
      WHERE l.user_id = $1 AND l.returned_at IS NULL
      ORDER BY l.due_at ASC`,
    [userId],
  );
}

export async function getLoanHistory(userId: number, limit = 30): Promise<HistoryLoan[]> {
  return query<HistoryLoan>(
    `SELECT l.id, e.book_id, b.title AS book_title, b.cover_url,
            l.issued_at, l.due_at, l.returned_at, l.fine_paise, l.renewals,
            (SELECT rating FROM book_ratings r WHERE r.user_id = $1 AND r.book_id = e.book_id) AS rating
       FROM loans l
       JOIN catalogue_entries ce ON ce.id = l.entry_id
       JOIN editions e ON e.id = ce.edition_id
       JOIN books b ON b.id = e.book_id
      WHERE l.user_id = $1 AND l.returned_at IS NOT NULL
      ORDER BY l.returned_at DESC
      LIMIT $2`,
    [userId, limit],
  );
}

export async function getRecentLoans(limit = 20): Promise<RecentLoan[]> {
  return query<RecentLoan>(
    `SELECT l.id, b.title AS book_title, u.full_name AS member_name, u.email AS member_email,
            ce.barcode, l.issued_at, l.due_at, l.returned_at, l.fine_paise
       FROM loans l
       JOIN catalogue_entries ce ON ce.id = l.entry_id
       JOIN editions e ON e.id = ce.edition_id
       JOIN books b ON b.id = e.book_id
       JOIN users u ON u.id = l.user_id
      ORDER BY l.issued_at DESC
      LIMIT $1`,
    [limit],
  );
}

export interface OverdueSweepResult {
  overdue: number;
  noticesCreated: number;
}

export async function runOverdueSweep(actor: Actor): Promise<OverdueSweepResult> {
  if (actor.role !== "LIBRARIAN") throw forbiddenError("Only librarians can run the overdue sweep.");

  return withTransaction(async (client) => {
    const overdue = await q<{
      id: number;
      user_id: number;
      user_email: string;
      user_name: string;
      book_title: string;
      due_at: string;
    }>(
      client,
      `SELECT l.id, l.user_id, u.email AS user_email, u.full_name AS user_name,
              b.title AS book_title, l.due_at
         FROM loans l
         JOIN users u ON u.id = l.user_id
         JOIN catalogue_entries ce ON ce.id = l.entry_id
         JOIN editions e ON e.id = ce.edition_id
         JOIN books b ON b.id = e.book_id
        WHERE l.returned_at IS NULL AND l.due_at < now()
        FOR UPDATE OF l SKIP LOCKED`,
    );

    let noticesCreated = 0;
    for (const loan of overdue) {
      const inserted = await q1<{ id: number }>(
        client,
        `INSERT INTO notifications (user_id, topic, payload)
         SELECT $1, 'loan.overdue', $2
          WHERE NOT EXISTS (
            SELECT 1 FROM notifications
             WHERE user_id = $1 AND topic = 'loan.overdue'
               AND payload->>'loanId' = $3
          )
         RETURNING id`,
        [loan.user_id, JSON.stringify({ loanId: loan.id, dueAt: loan.due_at }), String(loan.id)],
      );
      if (inserted) {
        noticesCreated += 1;
        await enqueueEmail(
          client,
          overdueMessage({
            email: loan.user_email,
            name: loan.user_name,
            loanId: loan.id,
            bookTitle: loan.book_title,
            dueAt: loan.due_at,
          }),
        );
      }
    }

    await writeAudit(client, actor.id, "OVERDUE_SWEEP", "loans", null, {
      overdue: overdue.length,
      noticesCreated,
    });

    return { overdue: overdue.length, noticesCreated };
  });
}
