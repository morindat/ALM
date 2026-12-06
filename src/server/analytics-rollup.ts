import { withTransaction } from "@/lib/db";

/** Rebuilds the recent week so late returns and catalogue corrections are included. */
export async function refreshAnalyticsRollups(): Promise<{ days: number }> {
  return withTransaction(async (client) => {
    await client.query(`DELETE FROM analytics_daily_totals WHERE day >= CURRENT_DATE - 7`);
    await client.query(`DELETE FROM analytics_book_daily WHERE day >= CURRENT_DATE - 7`);
    await client.query(`DELETE FROM analytics_subject_daily WHERE day >= CURRENT_DATE - 7`);

    await client.query(
      `WITH days AS (
         SELECT generate_series(CURRENT_DATE - 7, CURRENT_DATE, interval '1 day')::date AS day
       ), issued AS (
         SELECT (issued_at AT TIME ZONE 'UTC')::date AS day, count(*)::int AS count
           FROM loans WHERE issued_at >= (CURRENT_DATE - 7)::timestamptz
          GROUP BY 1
       ), returned AS (
         SELECT (returned_at AT TIME ZONE 'UTC')::date AS day, count(*)::int AS count
           FROM loans WHERE returned_at >= (CURRENT_DATE - 7)::timestamptz
          GROUP BY 1
       )
       INSERT INTO analytics_daily_totals (day, loans_issued, returns)
       SELECT days.day, COALESCE(issued.count, 0), COALESCE(returned.count, 0)
         FROM days LEFT JOIN issued USING (day) LEFT JOIN returned USING (day)`,
    );

    await client.query(
      `INSERT INTO analytics_book_daily (day, book_id, loan_count)
       SELECT (l.issued_at AT TIME ZONE 'UTC')::date, e.book_id, count(*)::int
         FROM loans l
         JOIN catalogue_entries ce ON ce.id = l.entry_id
         JOIN editions e ON e.id = ce.edition_id
        WHERE l.issued_at >= (CURRENT_DATE - 7)::timestamptz
        GROUP BY 1, e.book_id`,
    );

    await client.query(
      `INSERT INTO analytics_subject_daily (day, subject_id, loan_count)
       SELECT (l.issued_at AT TIME ZONE 'UTC')::date, bs.subject_id, count(DISTINCT l.id)::int
         FROM loans l
         JOIN catalogue_entries ce ON ce.id = l.entry_id
         JOIN editions e ON e.id = ce.edition_id
         JOIN book_subjects bs ON bs.book_id = e.book_id
        WHERE l.issued_at >= (CURRENT_DATE - 7)::timestamptz
        GROUP BY 1, bs.subject_id`,
    );

    await client.query(`DELETE FROM analytics_daily_totals WHERE day < CURRENT_DATE - 400`);
    await client.query(`DELETE FROM analytics_book_daily WHERE day < CURRENT_DATE - 400`);
    await client.query(`DELETE FROM analytics_subject_daily WHERE day < CURRENT_DATE - 400`);

    const result = await client.query<{ days: number }>(
      `SELECT count(*)::int AS days FROM analytics_daily_totals WHERE day >= CURRENT_DATE - 7`,
    );
    return { days: result.rows[0]?.days ?? 0 };
  });
}
