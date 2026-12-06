import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html?: string | null;
}

export type EmailDeliveryMode = "console" | "resend" | "ses" | "disabled";

export function emailDeliveryMode(): EmailDeliveryMode {
  const value = (process.env.EMAIL_DELIVERY ?? "console").toLowerCase();
  if (["console", "resend", "ses", "disabled"].includes(value)) {
    return value as EmailDeliveryMode;
  }
  throw new Error(`Unknown EMAIL_DELIVERY value: ${value}`);
}

let sesClient: SESv2Client | null = null;

async function sendWithResend(message: OutgoingEmail): Promise<string | null> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.RESEND_FROM?.trim() ||
    process.env.EMAIL_FROM?.trim() ||
    (process.env.SES_FROM_EMAIL
      ? `${process.env.SES_FROM_NAME?.trim() || "Ashoka Library"} <${process.env.SES_FROM_EMAIL.trim()}>`
      : "");
  if (!apiKey) throw new Error("RESEND_API_KEY is not configured.");
  if (!from) throw new Error("RESEND_FROM is not configured.");

  const testRecipient = process.env.EMAIL_TEST_REDIRECT?.trim();
  const recipient = testRecipient || message.to;
  const subject = testRecipient ? `[DEMO] ${message.subject}` : message.subject;
  const replyTo = process.env.RESEND_REPLY_TO?.trim();
  if (testRecipient && testRecipient !== message.to) {
    console.log(`[email:demo] redirecting ${message.to} -> ${testRecipient}`);
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject,
      ...(replyTo ? { reply_to: replyTo } : {}),
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`Resend returned HTTP ${response.status}: ${detail}`);
  }

  const result = (await response.json()) as { id?: string };
  return result.id ?? null;
}

async function sendWithSes(message: OutgoingEmail): Promise<string | null> {
  const fromEmail = process.env.SES_FROM_EMAIL?.trim();
  if (!fromEmail) throw new Error("SES_FROM_EMAIL is not configured.");
  const fromName = process.env.SES_FROM_NAME?.trim() || "Ashoka Library";
  const configurationSet = process.env.SES_CONFIGURATION_SET?.trim() || undefined;
  const region = process.env.AWS_REGION || process.env.S3_REGION || "ap-south-1";

  if (!sesClient) sesClient = new SESv2Client({ region });

  const result = await sesClient.send(
    new SendEmailCommand({
      FromEmailAddress: `${fromName} <${fromEmail}>`,
      Destination: { ToAddresses: [message.to] },
      Content: {
        Simple: {
          Subject: { Data: message.subject, Charset: "UTF-8" },
          Body: {
            Text: { Data: message.text, Charset: "UTF-8" },
            ...(message.html
              ? { Html: { Data: message.html, Charset: "UTF-8" } }
              : {}),
          },
        },
        ...(configurationSet ? { ConfigurationSetName: configurationSet } : {}),
      },
    }),
  );

  return result.MessageId ?? null;
}

export async function sendEmail(message: OutgoingEmail): Promise<string | null> {
  const mode = emailDeliveryMode();
  if (mode === "disabled") throw new Error("Email delivery is disabled.");
  if (mode === "console") {
    console.log(
      `[email:console] to=${message.to} subject=${JSON.stringify(message.subject)}`,
    );
    return `console-${Date.now()}`;
  }
  if (mode === "resend") return sendWithResend(message);
  return sendWithSes(message);
}
