import { ShieldCheck } from "lucide-react";
import { recentAudit } from "@/server/audit";
import { formatDateTime } from "@/lib/format";

const ACTION_TONE: Record<string, string> = {
  LOAN_ISSUED: "border-moss-500/20 bg-moss-50 text-moss-700",
  LOAN_RETURNED: "border-ink-900/15 bg-paper-200 text-ink-900/55",
  LOAN_RENEWED: "border-brass-500/20 bg-brass-50 text-brass-600",
  HOLD_EXPIRED: "border-clay-500/20 bg-clay-50 text-clay-600",
  HOLDS_EXPIRED: "border-clay-500/20 bg-clay-50 text-clay-600",
  CATALOGUE_ENTRY_CREATED: "border-moss-500/20 bg-moss-50 text-moss-700",
  COPY_WITHDRAWN: "border-clay-500/20 bg-clay-50 text-clay-600",
  BOOK_ARCHIVED: "border-clay-500/20 bg-clay-50 text-clay-600",
};

export default async function AuditPage() {
  const entries = await recentAudit(100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Append-only</p>
          <h2 className="display mt-1 text-[24px] font-semibold text-ink-950">Audit trail</h2>
          <p className="mt-1.5 max-w-2xl text-[11px] leading-5 text-ink-900/45">
            Every privileged mutation records its actor, action, target and a machine-readable
            detail object. Readers cannot edit or delete entries; the log is readable by librarians
            only.
          </p>
        </div>
        <span className="flex items-center gap-1.5 text-[11px] text-ink-900/40">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          {entries.length} recent entries
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-paper-300 bg-paper-50">
        <table className="w-full min-w-[760px] text-left text-[11px]">
          <thead className="bg-paper-200/60 text-[9px] uppercase tracking-[0.1em] text-ink-900/45">
            <tr>
              <th className="px-3 py-2.5 font-semibold">When</th>
              <th className="px-3 py-2.5 font-semibold">Actor</th>
              <th className="px-3 py-2.5 font-semibold">Action</th>
              <th className="hidden px-3 py-2.5 font-semibold sm:table-cell">Target</th>
              <th className="px-3 py-2.5 font-semibold">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-paper-300/70">
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td className="whitespace-nowrap px-3 py-2.5 text-ink-900/45">
                  {formatDateTime(entry.created_at)}
                </td>
                <td className="px-3 py-2.5">
                  <p className="font-medium text-ink-900/70">{entry.actor_name ?? "system"}</p>
                  <p className="text-[9px] text-ink-900/35">{entry.actor_email ?? "—"}</p>
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`pill ${
                      ACTION_TONE[entry.action] ?? "border-paper-300 bg-paper-100 text-ink-900/55"
                    }`}
                  >
                    {entry.action.replaceAll("_", " ").toLowerCase()}
                  </span>
                </td>
                <td className="hidden px-3 py-2.5 text-ink-900/45 sm:table-cell">
                  {entry.target_type}
                  {entry.target_id ? ` #${entry.target_id}` : ""}
                </td>
                <td className="max-w-[340px] px-3 py-2.5">
                  <details>
                    <summary className="cursor-pointer text-[10px] text-ink-900/40 hover:text-ink-900/70">
                      View diff
                    </summary>
                    <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-paper-100 p-2 font-mono text-[9px] leading-4 text-ink-900/55">
                      {JSON.stringify(entry.detail, null, 2)}
                    </pre>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {entries.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-ink-900/40">No audited actions yet.</p>
        ) : null}
      </div>
    </div>
  );
}
