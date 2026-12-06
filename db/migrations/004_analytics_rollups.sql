CREATE TABLE analytics_daily_totals (
  day          date PRIMARY KEY,
  loans_issued integer NOT NULL DEFAULT 0,
  returns      integer NOT NULL DEFAULT 0
);

CREATE TABLE analytics_book_daily (
  day        date NOT NULL,
  book_id    bigint NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  loan_count integer NOT NULL CHECK (loan_count >= 0),
  PRIMARY KEY (day, book_id)
);
CREATE INDEX analytics_book_daily_book_idx ON analytics_book_daily (book_id, day);

CREATE TABLE analytics_subject_daily (
  day        date NOT NULL,
  subject_id bigint NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  loan_count integer NOT NULL CHECK (loan_count >= 0),
  PRIMARY KEY (day, subject_id)
);
CREATE INDEX analytics_subject_daily_subject_idx ON analytics_subject_daily (subject_id, day);

-- Initial 400-day backfill. Subsequent scheduled runs rebuild only the last week.
WITH days AS (
  SELECT generate_series(CURRENT_DATE - 400, CURRENT_DATE, interval '1 day')::date AS day
), issued AS (
  SELECT (issued_at AT TIME ZONE 'UTC')::date AS day, count(*)::int AS count
    FROM loans WHERE issued_at >= (CURRENT_DATE - 400)::timestamptz GROUP BY 1
), returned AS (
  SELECT (returned_at AT TIME ZONE 'UTC')::date AS day, count(*)::int AS count
    FROM loans WHERE returned_at >= (CURRENT_DATE - 400)::timestamptz GROUP BY 1
)
INSERT INTO analytics_daily_totals (day, loans_issued, returns)
SELECT days.day, COALESCE(issued.count, 0), COALESCE(returned.count, 0)
  FROM days LEFT JOIN issued USING (day) LEFT JOIN returned USING (day);

INSERT INTO analytics_book_daily (day, book_id, loan_count)
SELECT (l.issued_at AT TIME ZONE 'UTC')::date, e.book_id, count(*)::int
  FROM loans l
  JOIN catalogue_entries ce ON ce.id = l.entry_id
  JOIN editions e ON e.id = ce.edition_id
 WHERE l.issued_at >= (CURRENT_DATE - 400)::timestamptz
 GROUP BY 1, e.book_id;

INSERT INTO analytics_subject_daily (day, subject_id, loan_count)
SELECT (l.issued_at AT TIME ZONE 'UTC')::date, bs.subject_id, count(DISTINCT l.id)::int
  FROM loans l
  JOIN catalogue_entries ce ON ce.id = l.entry_id
  JOIN editions e ON e.id = ce.edition_id
  JOIN book_subjects bs ON bs.book_id = e.book_id
 WHERE l.issued_at >= (CURRENT_DATE - 400)::timestamptz
 GROUP BY 1, bs.subject_id;
