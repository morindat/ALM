import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { query, withTransaction } from "@/lib/db";
import { sendEmail } from "@/server/email-provider";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

interface OutboxEmail {
  id: number;
  recipient_email: string;
  subject: string;
  body_text: string;
  body_html: string | null;
  attempts: number;
}

function authorized(request: Request): boolean {
  const expected = process.env.CRON_SECRET ?? "";
  const header = request.headers.get("authorization") ?? "";
  const supplied = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return Boolean(expected && supplied && a.length === b.length && timingSafeEqual(a, b));
}

export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const batch = await withTransaction(async (client) => {
      await client.query(
        `UPDATE email_outbox
            SET status = 'PENDING', locked_at = NULL
          WHERE status = 'SENDING' AND locked_at < now() - interval '10 minutes'`,
      );
      const result = await client.query<OutboxEmail>(
        `WITH picked AS (
           SELECT id FROM email_outbox
            WHERE status = 'PENDING' AND next_attempt_at <= now()
            ORDER BY next_attempt_at, id
            LIMIT 25 FOR UPDATE SKIP LOCKED
         )
         UPDATE email_outbox o
            SET status = 'SENDING', locked_at = now(), attempts = o.attempts + 1
           FROM picked WHERE o.id = picked.id
         RETURNING o.id, o.recipient_email::text, o.subject, o.body_text,
                   o.body_html, o.attempts`,
      );
      return result.rows;
    });

    let sent = 0;
    let failed = 0;
    for (const email of batch) {
      try {
        const messageId = await sendEmail({
          to: email.recipient_email,
          subject: email.subject,
          text: email.body_text,
          html: email.body_html,
        });
        await query(
          `UPDATE email_outbox
              SET status = 'SENT', sent_at = now(), locked_at = NULL,
                  ses_message_id = $2, last_error = NULL
            WHERE id = $1`,
          [email.id, messageId],
        );
        sent += 1;
      } catch (error) {
        const delaySeconds = Math.min(300, 15 * 2 ** Math.max(0, email.attempts - 1));
        await query(
          `UPDATE email_outbox
              SET status = CASE WHEN attempts >= 5 THEN 'FAILED' ELSE 'PENDING' END,
                  locked_at = NULL,
                  last_error = $2,
                  next_attempt_at = now() + make_interval(secs => $3)
            WHERE id = $1`,
          [email.id, (error as Error).message.slice(0, 500), delaySeconds],
        );
        failed += 1;
      }
    }

    return NextResponse.json({ status: "ok", claimed: batch.length, sent, failed });
  } catch {
    return NextResponse.json({ error: "Email worker failed." }, { status: 500 });
  }
}
