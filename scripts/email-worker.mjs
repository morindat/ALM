#!/usr/bin/env node
/**
 * Email outbox worker.
 *
 * Runs outside the Next.js request path. Claims PENDING rows with
 * FOR UPDATE SKIP LOCKED, sends them through SES (or logs them in local
 * console mode), and retries failures with exponential backoff.
 *
 * Local:
 *   EMAIL_DELIVERY=console node scripts/email-worker.mjs
 *   EMAIL_WORKER_ONCE=1 node scripts/email-worker.mjs
 *
 * Production worker:
 *   EMAIL_DELIVERY=resend node scripts/email-worker.mjs  (Vercel/no-AWS)
 *   EMAIL_DELIVERY=ses node scripts/email-worker.mjs     (AWS optional)
 */
import { Client } from "pg";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // Optional local file.
  }
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required for the email worker.");
}

const delivery = (process.env.EMAIL_DELIVERY ?? "console").toLowerCase();
const region = process.env.AWS_REGION ?? "ap-south-1";
const fromEmail = process.env.SES_FROM_EMAIL?.trim();
const fromName = process.env.SES_FROM_NAME?.trim() || "Ashoka Library";
const configurationSet = process.env.SES_CONFIGURATION_SET?.trim() || undefined;
const resendApiKey = process.env.RESEND_API_KEY?.trim();
const resendFrom =
  process.env.RESEND_FROM?.trim() ||
  process.env.EMAIL_FROM?.trim() ||
  (fromEmail ? `${fromName} <${fromEmail}>` : "");
const intervalMs = Math.max(1000, Number(process.env.EMAIL_WORKER_INTERVAL_MS ?? 15000));
const batchSize = Math.min(100, Math.max(1, Number(process.env.EMAIL_WORKER_BATCH_SIZE ?? 25)));
const maxAttempts = Math.max(1, Number(process.env.EMAIL_MAX_ATTEMPTS ?? 5));
const once = process.env.EMAIL_WORKER_ONCE === "1";

if (!["console", "resend", "ses", "disabled"].includes(delivery)) {
  throw new Error(`Unknown EMAIL_DELIVERY value: ${delivery}`);
}
if (delivery === "ses" && !fromEmail) {
  throw new Error("SES_FROM_EMAIL is required when EMAIL_DELIVERY=ses.");
}
if (delivery === "resend" && (!resendApiKey || !resendFrom)) {
  throw new Error("RESEND_API_KEY and RESEND_FROM are required when EMAIL_DELIVERY=resend.");
}

const db = new Client({ connectionString });
await db.connect();
const ses = delivery === "ses" ? new SESv2Client({ region }) : null;

async function reclaimStuck() {
  await db.query(
    `UPDATE email_outbox
        SET status = 'PENDING', locked_at = NULL
      WHERE status = 'SENDING'
        AND locked_at < now() - interval '10 minutes'`,
  );
}

async function claimBatch() {
  const { rows } = await db.query(
    `UPDATE email_outbox o
        SET status = 'SENDING', locked_at = now(), attempts = o.attempts + 1
       FROM (
         SELECT id
           FROM email_outbox
          WHERE status = 'PENDING' AND next_attempt_at <= now()
          ORDER BY next_attempt_at, id
          LIMIT $1
          FOR UPDATE SKIP LOCKED
       ) claimed
      WHERE o.id = claimed.id
      RETURNING o.id, o.recipient_email, o.subject, o.body_text, o.body_html,
                o.template, o.attempts, o.payload`,
    [batchSize],
  );
  return rows;
}

async function sendWithSes(row) {
  if (!ses || !fromEmail) throw new Error("SES is not configured.");
  const command = new SendEmailCommand({
    FromEmailAddress: `${fromName} <${fromEmail}>`,
    Destination: { ToAddresses: [row.recipient_email] },
    Content: {
      Simple: {
        Subject: { Data: row.subject, Charset: "UTF-8" },
        Body: {
          Text: { Data: row.body_text, Charset: "UTF-8" },
          ...(row.body_html
            ? { Html: { Data: row.body_html, Charset: "UTF-8" } }
            : {}),
        },
      },
      ...(configurationSet ? { ConfigurationSetName: configurationSet } : {}),
    },
  });
  const result = await ses.send(command);
  return result.MessageId ?? null;
}

async function sendWithResend(row) {
  if (!resendApiKey || !resendFrom) throw new Error("Resend is not configured.");
  const testRecipient = process.env.EMAIL_TEST_REDIRECT?.trim();
  const recipient = testRecipient || row.recipient_email;
  const subject = testRecipient ? `[DEMO] ${row.subject}` : row.subject;
  const replyTo = process.env.RESEND_REPLY_TO?.trim();
  if (testRecipient && testRecipient !== row.recipient_email) {
    console.log(`[email:demo] redirecting ${row.recipient_email} -> ${testRecipient}`);
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: resendFrom,
      to: [recipient],
      subject,
      ...(replyTo ? { reply_to: replyTo } : {}),
      text: row.body_text,
      ...(row.body_html ? { html: row.body_html } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Resend returned HTTP ${response.status}: ${detail}`);
  }
  const result = await response.json();
  return result.id ?? null;
}

async function sendWithConsole(row) {
  console.log(
    `[email:console] id=${row.id} to=${row.recipient_email} template=${row.template} subject=${JSON.stringify(row.subject)}`,
  );
  if (process.env.EMAIL_CONSOLE_BODY === "1") {
    console.log(row.body_text);
  }
  return `console-${row.id}`;
}

async function markSent(id, messageId) {
  await db.query(
    `UPDATE email_outbox
        SET status = 'SENT', sent_at = now(), locked_at = NULL,
            ses_message_id = $2, last_error = NULL
      WHERE id = $1`,
    [id, messageId],
  );
}

async function markFailed(row, error) {
  const message = String(error instanceof Error ? error.message : error).slice(0, 2000);
  if (row.attempts >= maxAttempts) {
    await db.query(
      `UPDATE email_outbox
          SET status = 'FAILED', locked_at = NULL, last_error = $2
        WHERE id = $1`,
      [row.id, message],
    );
    return;
  }

  const delaySeconds = Math.min(300, 15 * 2 ** Math.max(0, row.attempts - 1));
  await db.query(
    `UPDATE email_outbox
        SET status = 'PENDING', locked_at = NULL, last_error = $2,
            next_attempt_at = now() + make_interval(secs => $3)
      WHERE id = $1`,
    [row.id, message, delaySeconds],
  );
}

async function tick() {
  if (delivery === "disabled") return 0;
  await reclaimStuck();
  const rows = await claimBatch();
  for (const row of rows) {
    try {
      const messageId =
        delivery === "resend"
          ? await sendWithResend(row)
          : delivery === "ses"
            ? await sendWithSes(row)
            : await sendWithConsole(row);
      await markSent(row.id, messageId);
    } catch (error) {
      console.error(`[email] failed id=${row.id}:`, error);
      await markFailed(row, error);
    }
  }
  return rows.length;
}

async function main() {
  console.log(
    `[email-worker] started delivery=${delivery} region=${region} batch=${batchSize} interval=${intervalMs}ms`,
  );

  if (once) {
    const sent = await tick();
    console.log(`[email-worker] one-shot complete; processed ${sent} row(s)`);
    await db.end();
    return;
  }

  for (;;) {
    try {
      await tick();
    } catch (error) {
      console.error("[email-worker] tick failed:", error);
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

main().catch(async (error) => {
  console.error("[email-worker] fatal:", error);
  await db.end().catch(() => {});
  process.exit(1);
});
