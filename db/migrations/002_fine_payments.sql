-- Record when a librarian has settled a fine. NULL means unpaid.
ALTER TABLE loans ADD COLUMN fine_paid_at timestamptz;

CREATE INDEX loans_unpaid_fines_idx
  ON loans (user_id)
  WHERE returned_at IS NOT NULL
    AND fine_paid_at IS NULL
    AND fine_paise > 0;
