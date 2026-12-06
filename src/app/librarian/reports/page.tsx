import Link from "next/link";
import { BarChart3, Info } from "lucide-react";
import { getAnalytics } from "@/server/analytics";
import { recentAudit } from "@/server/audit";
import { relativeTime } from "@/lib/format";
import { Stat } from "@/components/page-parts";

const PERIODS = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
];

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const requested = Number((await searchParams).days);
  const days = PERIODS.some((period) => period.days === requested) ? requested : 30;
  const [analytics, audit] = await Promise.all([getAnalytics(days), recentAudit(6)]);

  const maxPopular = Math.max(1, ...analytics.popular.map((row) => row.loans));
  const maxTrend = Math.max(1, ...analytics.trends.map((row) => row.loans));
  const maxPressure = Math.max(1, ...analytics.pressure.map((row) => row.pressure));

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Acquisition evidence</p>
          <h2 className="display mt-1 text-[24px] font-semibold text-ink-950">
            What the community is reading — and waiting for
          </h2>
          <p className="mt-1.5 max-w-2xl text-[11px] leading-5 text-ink-900/45">
            Numbers are derived from loans, holds and lists. Popularity measures access, not
            quality; hold pressure is unbounded at zero copies, so it is always shown with the copy
            count.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-paper-300 bg-paper-50 p-1">
          {PERIODS.map((period) => (
            <Link
              key={period.days}
              href={`/librarian/reports?days=${period.days}`}
              className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
                days === period.days
                  ? "bg-ink-900 text-paper-50"
                  : "text-ink-900/50 hover:bg-paper-200"
              }`}
            >
              {period.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Loans issued" value={analytics.metrics.loans_issued} hint={`last ${days} days`} />
        <Stat label="Returns" value={analytics.metrics.returns} hint={`last ${days} days`} />
        <Stat label="Live holds" value={analytics.metrics.live_holds} hint="queued or ready" />
        <Stat
          label="Overdue rate"
          value={`${analytics.metrics.overdue_rate}%`}
          hint={`${analytics.metrics.overdue_open} of ${analytics.metrics.open_loans} open loans`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Most borrowed</p>
              <h3 className="display mt-1 text-[18px] font-semibold text-ink-950">Popular titles</h3>
            </div>
            <BarChart3 className="h-4 w-4 text-ink-900/25" aria-hidden />
          </div>
          <ul className="mt-4 space-y-3">
            {analytics.popular.map((row) => (
              <li key={row.id}>
                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                  <Link href={`/books/${row.id}`} className="line-clamp-1 text-ink-900/70 hover:underline">
                    {row.title}
                  </Link>
                  <span className="shrink-0 font-semibold text-ink-900/60">
                    {row.loans} loan{row.loans === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper-200">
                  <div
                    className="h-full rounded-full bg-moss-500/70"
                    style={{ width: `${(row.loans / maxPopular) * 100}%` }}
                  />
                </div>
              </li>
            ))}
            {analytics.popular.length === 0 ? (
              <li className="text-[11px] text-ink-900/35">No loans in this period.</li>
            ) : null}
          </ul>
        </section>

        <section className="card p-5">
          <div>
            <p className="eyebrow">Hold pressure</p>
            <h3 className="display mt-1 text-[18px] font-semibold text-ink-950">
              Highest demand per available copy
            </h3>
          </div>
          <ul className="mt-4 space-y-3">
            {analytics.pressure.map((row) => (
              <li key={row.id}>
                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                  <Link href={`/books/${row.id}`} className="line-clamp-1 text-ink-900/70 hover:underline">
                    {row.title}
                  </Link>
                  <span className="shrink-0 text-ink-900/45">
                    {row.holds} hold{row.holds === 1 ? "" : "s"} · {row.available_count} copies
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper-200">
                  <div
                    className="h-full rounded-full bg-brass-500/70"
                    style={{ width: `${Math.min(100, (row.pressure / maxPressure) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
            {analytics.pressure.length === 0 ? (
              <li className="text-[11px] text-ink-900/35">No live holds.</li>
            ) : null}
          </ul>
        </section>

        <section className="card p-5">
          <div>
            <p className="eyebrow">Subject trends</p>
            <h3 className="display mt-1 text-[18px] font-semibold text-ink-950">
              Where borrowing is concentrated
            </h3>
          </div>
          <ul className="mt-4 space-y-3">
            {analytics.trends.map((row) => (
              <li key={row.name}>
                <div className="flex items-baseline justify-between gap-2 text-[11px]">
                  <span className="text-ink-900/70">{row.name}</span>
                  <span className="text-ink-900/45">
                    {row.loans} loan{row.loans === 1 ? "" : "s"} · {row.holds} hold{row.holds === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-paper-200">
                  <div
                    className="h-full rounded-full bg-ink-800/60"
                    style={{ width: `${(row.loans / maxTrend) * 100}%` }}
                  />
                </div>
              </li>
            ))}
            {analytics.trends.length === 0 ? (
              <li className="text-[11px] text-ink-900/35">No subject activity in this period.</li>
            ) : null}
          </ul>
        </section>

        <section className="card p-5">
          <div>
            <p className="eyebrow">Frequently curated</p>
            <h3 className="display mt-1 text-[18px] font-semibold text-ink-950">
              Titles that appear on the most lists
            </h3>
          </div>
          <ul className="mt-4 space-y-2.5">
            {analytics.curated.map((row) => (
              <li key={row.id} className="flex items-start justify-between gap-3 text-[11px]">
                <Link href={`/books/${row.id}`} className="line-clamp-2 text-ink-900/70 hover:underline">
                  {row.title}
                </Link>
                <span className="shrink-0 rounded-full bg-paper-200 px-2 py-0.5 text-[9px] text-ink-900/50">
                  {row.lists} list{row.lists === 1 ? "" : "s"}
                  {row.kinds ? ` · ${row.kinds.toLowerCase()}` : ""}
                </span>
              </li>
            ))}
            {analytics.curated.length === 0 ? (
              <li className="text-[11px] text-ink-900/35">No lists contain catalogue items yet.</li>
            ) : null}
          </ul>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Audit trail</p>
              <h3 className="display mt-1 text-[18px] font-semibold text-ink-950">
                Latest privileged actions
              </h3>
            </div>
            <Link href="/librarian/audit" className="text-[10px] text-ink-900/40 hover:text-ink-900">
              Full log →
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-paper-300/70">
            {audit.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-3 py-2 text-[11px]">
                <div>
                  <p className="font-medium text-ink-900/65">
                    {entry.action.replaceAll("_", " ").toLowerCase()}
                  </p>
                  <p className="text-[9px] text-ink-900/35">
                    {entry.actor_name ?? "system"} · {entry.target_type}
                    {entry.target_id ? ` #${entry.target_id}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-[9px] text-ink-900/30">
                  {relativeTime(entry.created_at)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-brass-500/20 bg-brass-50/60 p-5">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-brass-600">
              <Info className="h-3.5 w-3.5" aria-hidden />
              Read the numbers carefully
            </p>
            <ul className="mt-2.5 space-y-2 text-[11px] leading-5 text-ink-900/55">
              <li>
                <strong>Popular</strong> is loans issued, not quality. A short-loan textbook can
                outrank a novel no one finishes.
              </li>
              <li>
                <strong>Hold pressure</strong> is live holds per available copy. At zero copies the
                ratio is shown against one, so the copy count matters.
              </li>
              <li>
                <strong>Curated</strong> counts distinct lists containing a title, capped per list,
                so one enthusiast cannot skew it.
              </li>
              <li>
                <strong>Overdue rate</strong> is a management signal, not a judgement about readers.
              </li>
            </ul>
          </div>
          <div className="rounded-xl border border-paper-300 bg-paper-50 p-4 text-[10px] leading-4 text-ink-900/40">
            Analytics read rollups and indexed queries. No aggregation over the primary happens on
            a page load in the production design; this implementation runs the queries directly for
            the demo dataset.
          </div>
        </aside>
      </div>
    </div>
  );
}
