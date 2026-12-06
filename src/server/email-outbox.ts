import type { PoolClient } from "pg";
import { q } from "@/lib/db";
import { formatDate } from "@/lib/format";

export interface EmailMessage {
  userId?: number | null;
  to: string;
  template: string;
  subject: string;
  text: string;
  html?: string;
  payload?: Record<string, unknown>;
}

/**
 * Writes an email to the outbox inside the caller's transaction. Sending is
 * deliberately not part of this transaction; the worker handles retries.
 */
export async function enqueueEmail(client: PoolClient, message: EmailMessage): Promise<void> {
  const recipient = message.to.trim().toLowerCase();
  if (!recipient) return;

  await q(
    client,
    `INSERT INTO email_outbox
       (user_id, recipient_email, template, subject, body_text, body_html, payload)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [
      message.userId ?? null,
      recipient,
      message.template,
      message.subject,
      message.text,
      message.html ?? null,
      JSON.stringify(message.payload ?? {}),
    ],
  );
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function wrapHtml(title: string, body: string, actionLabel: string, actionUrl: string): string {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#fbf6ec;color:#16233a;font-family:Georgia,serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fffdf8;border:1px solid #e7dcc8;border-radius:16px;padding:28px;">
          <tr><td>
            <p style="margin:0 0 8px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#956b23;">Ashoka Library</p>
            <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escapeHtml(title)}</h1>
            <div style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.7;color:#3b4658;">${body}</div>
            <p style="margin:24px 0 0;">
              <a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:#16233a;color:#fffdf8;text-decoration:none;padding:10px 16px;border-radius:999px;font-family:Inter,Arial,sans-serif;font-size:13px;">${escapeHtml(actionLabel)}</a>
            </p>
          </td></tr>
        </table>
        <p style="max-width:560px;margin:14px auto 0;font-family:Inter,Arial,sans-serif;font-size:10px;line-height:1.5;color:#8b8578;">You received this because of activity on your Ashoka Library account.</p>
      </td></tr>
    </table>
  </body>
</html>`;
}

export function holdReadyMessage(input: {
  email: string;
  name: string;
  bookId: number;
  bookTitle: string;
  holdId: number;
  expiresAt: string | null;
  pickupBarcode?: string | null;
}): EmailMessage {
  const due = input.expiresAt ? formatDate(input.expiresAt) : "72 hours";
  const actionUrl = `${siteUrl()}/me`;
  const barcodeLine = input.pickupBarcode ? `\n\nPickup barcode: ${input.pickupBarcode}` : "";
  const text = `Hello ${input.name},\n\n“${input.bookTitle}” is ready for you to collect. Your reservation is held until ${due}.${barcodeLine}\n\nPlease collect it before then; after that it returns to the queue.\n\nOpen your loans and holds: ${actionUrl}\n\nAshoka Library`;
  return {
    to: input.email,
    template: "hold.ready",
    subject: `Ready to collect: ${input.bookTitle}`,
    text,
    html: wrapHtml(
      `“${input.bookTitle}” is ready`,
      `<p>Hello ${escapeHtml(input.name)},</p><p>Your reservation is waiting at the library desk. It is held for you until <strong>${escapeHtml(due)}</strong>.</p>${input.pickupBarcode ? `<p>Show this pickup barcode at the desk: <code style="font-size:16px;font-weight:bold;">${escapeHtml(input.pickupBarcode)}</code></p>` : ""}<p>If it is not collected by then, it returns to the queue.</p>`,
      "Open my library",
      actionUrl,
    ),
    payload: {
      bookId: input.bookId,
      holdId: input.holdId,
      barcode: input.pickupBarcode ?? null,
    },
  };
}

export function overdueMessage(input: {
  email: string;
  name: string;
  loanId: number;
  bookTitle: string;
  dueAt: string;
}): EmailMessage {
  const actionUrl = `${siteUrl()}/me`;
  const due = formatDate(input.dueAt);
  const text = `Hello ${input.name},\n\n“${input.bookTitle}” was due on ${due} and is now overdue. Please return it as soon as you can; fines accrue while it remains out.\n\nOpen your loans: ${actionUrl}\n\nAshoka Library`;
  return {
    to: input.email,
    template: "loan.overdue",
    subject: `Overdue: ${input.bookTitle}`,
    text,
    html: wrapHtml(
      `“${input.bookTitle}” is overdue`,
      `<p>Hello ${escapeHtml(input.name)},</p><p>This loan was due on <strong>${escapeHtml(due)}</strong>. Please return it as soon as you can; fines accrue while it remains out.</p>`,
      "Open my loans",
      actionUrl,
    ),
    payload: { loanId: input.loanId, bookId: null },
  };
}
