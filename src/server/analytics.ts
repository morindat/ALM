import { query, queryOne } from "@/lib/db";

export interface AnalyticsMetrics {
  loans_issued: number;
  returns: number;
  members: number;
  live_holds: number;
  open_loans: number;
  overdue_open: number;
  available_copies: number;
  overdue_rate: number;
}

export interface PopularBook {
  id: number;
  title: string;
  loans: number;
  available_count: number;
}

export interface CuratedTitle {
  id: number;
  title: string;
  lists: number;
  kinds: string | null;
}

export interface SubjectTrend {
  name: string;
  loans: number;
  holds: number;
}

export interface HoldPressure {
  id: number;
  title: string;
  available_count: number;
  holds: number;
  pressure: number;
}

export interface Analytics {
  days: number;
  metrics: AnalyticsMetrics;
  popular: PopularBook[];
  curated: CuratedTitle[];
  trends: SubjectTrend[];
  pressure: HoldPressure[];
}

export async function getAnalytics(daysInput = 30): Promise<Analytics> {
  const days = Math.min(Math.max(Math.round(daysInput), 1), 365);

  const [metricsRow, popular, curated, trends, pressure] = await Promise.all([
    queryOne<Omit<AnalyticsMetrics, "overdue_rate">>(
      `SELECT
         (SELECT coalesce(sum(loans_issued), 0)::int FROM analytics_daily_totals
           WHERE day >= CURRENT_DATE - ($1 - 1)) AS loans_issued,
         (SELECT coalesce(sum(returns), 0)::int FROM analytics_daily_totals
           WHERE day >= CURRENT_DATE - ($1 - 1)) AS returns,
         (SELECT count(*)::int FROM users WHERE status = 'ACTIVE') AS members,
         (SELECT count(*)::int FROM holds WHERE status IN ('QUEUED','READY')) AS live_holds,
         (SELECT count(*)::int FROM loans WHERE returned_at IS NULL) AS open_loans,
         (SELECT count(*)::int FROM loans
           WHERE returned_at IS NULL AND due_at < now()) AS overdue_open,
         (SELECT count(*)::int FROM catalogue_entries WHERE status = 'AVAILABLE') AS available_copies`,
      [days],
    ),
    query<PopularBook>(
      `SELECT b.id, b.title, b.available_count, sum(d.loan_count)::int AS loans
         FROM analytics_book_daily d
         JOIN books b ON b.id = d.book_id
        WHERE d.day >= CURRENT_DATE - ($1 - 1) AND b.archived_at IS NULL
        GROUP BY b.id, b.title, b.available_count
        ORDER BY loans DESC, b.title ASC
        LIMIT 8`,
      [days],
    ),
    query<CuratedTitle>(
      `SELECT b.id, b.title, count(DISTINCT i.list_id)::int AS lists,
              string_agg(DISTINCT rl.list_kind::text, ', ' ORDER BY rl.list_kind::text) AS kinds
         FROM list_items i
         JOIN reading_lists rl ON rl.id = i.list_id
         JOIN books b ON b.id = i.book_id
        GROUP BY b.id, b.title
        ORDER BY lists DESC, b.title ASC
        LIMIT 8`,
    ),
    query<SubjectTrend>(
      `SELECT s.name, sum(d.loan_count)::int AS loans,
              (SELECT count(*)::int
                 FROM holds h
                 JOIN book_subjects bs2 ON bs2.book_id = h.book_id
                WHERE bs2.subject_id = s.id AND h.status IN ('QUEUED','READY')) AS holds
         FROM analytics_subject_daily d
         JOIN subjects s ON s.id = d.subject_id
        WHERE d.day >= CURRENT_DATE - ($1 - 1)
        GROUP BY s.id, s.name
        ORDER BY loans DESC, s.name ASC
        LIMIT 8`,
      [days],
    ),
    query<HoldPressure>(
      `SELECT b.id, b.title, b.available_count, count(h.id)::int AS holds,
              round(count(h.id)::numeric / GREATEST(b.available_count, 1), 2)::float8 AS pressure
         FROM books b
         JOIN holds h ON h.book_id = b.id
        WHERE h.status IN ('QUEUED','READY') AND b.archived_at IS NULL
        GROUP BY b.id, b.title, b.available_count
        ORDER BY pressure DESC, holds DESC, b.title ASC
        LIMIT 8`,
    ),
  ]);

  const metricsBase = metricsRow ?? {
    loans_issued: 0,
    returns: 0,
    members: 0,
    live_holds: 0,
    open_loans: 0,
    overdue_open: 0,
    available_copies: 0,
  };

  return {
    days,
    metrics: {
      ...metricsBase,
      overdue_rate:
        metricsBase.open_loans === 0
          ? 0
          : Math.round((metricsBase.overdue_open / metricsBase.open_loans) * 1000) / 10,
    },
    popular,
    curated,
    trends,
    pressure,
  };
}
