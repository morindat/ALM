-- =====================================================================
--  Transactional email outbox
--
--  Rows are written in the same transaction as the notification they
--  describe. A worker delivers them through SES and retries failures.
--  Email delivery therefore never rolls back a circulation transaction.
-- =====================================================================

CREATE TYPE email_status AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED');

CREATE TABLE email_outbox (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id          bigint REFERENCES users(id) ON DELETE SET NULL,
  recipient_email  citext NOT NULL,
  template         text NOT NULL,
  subject          text NOT NULL,
  body_text        text NOT NULL,
  body_html        text,
  payload          jsonb NOT NULL DEFAULT '{}'::jsonb,
  status           email_status NOT NULL DEFAULT 'PENDING',
  attempts         int NOT NULL DEFAULT 0,
  next_attempt_at  timestamptz NOT NULL DEFAULT now(),
  locked_at        timestamptz,
  last_error       text,
  ses_message_id   text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  sent_at          timestamptz
);

CREATE INDEX email_outbox_pending_idx
  ON email_outbox (next_attempt_at, id)
  WHERE status = 'PENDING';

CREATE INDEX email_outbox_stuck_idx
  ON email_outbox (locked_at)
  WHERE status = 'SENDING';

CREATE INDEX email_outbox_user_idx
  ON email_outbox (user_id, created_at DESC);
