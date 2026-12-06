import Link from "next/link";
import {
  Archive,
  BookCopy,
  CheckCircle2,
  GitMerge,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { getBookDetail } from "@/server/catalogue";
import { getCatalogueRows, getCopiesForBook } from "@/server/librarian";
import {
  archiveBookAction,
  createBookAction,
  mergeWorksAction,
  withdrawCopyAction,
} from "@/actions/catalogue";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";

export default async function LibrarianCataloguePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; book?: string; created?: string; updated?: string }>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const selectedId = Number(params.book);
  const created = params.created ? Number(params.created) : null;
  const updated = Boolean(params.updated);

  const [rows, selected] = await Promise.all([
    getCatalogueRows(q),
    Number.isFinite(selectedId) && selectedId > 0 ? getBookDetail(selectedId, null) : Promise.resolve(null),
  ]);
  const copies = selected ? await getCopiesForBook(selected.id) : [];

  return (
    <div className="space-y-6">
      {created ? (
        <div className="flex items-start gap-2 rounded-xl border border-moss-500/20 bg-moss-50 px-4 py-3 text-[12px] text-moss-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            Catalogue record created. Barcodes were generated automatically and are visible under
            “Copies”.
          </span>
        </div>
      ) : null}
      {updated ? (
        <div className="flex items-start gap-2 rounded-xl border border-moss-500/20 bg-moss-50 px-4 py-3 text-[12px] text-moss-700">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Work updated. The search index was regenerated and the change is in the audit trail.</span>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <form action="/librarian/catalogue" method="get" className="flex flex-1 items-center gap-2 rounded-xl border border-paper-300 bg-paper-50 p-1.5">
          <Search className="ml-2 h-4 w-4 shrink-0 text-ink-900/35" aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search the catalogue by title…"
            aria-label="Search the catalogue"
            className="min-w-0 flex-1 border-0 bg-transparent py-1.5 text-[12px] text-ink-900 placeholder:text-ink-900/35 focus:outline-none"
          />
          <button type="submit" className="btn-secondary btn-small shrink-0">
            Search
          </button>
        </form>
        <span className="text-[11px] text-ink-900/35">{rows.length} records</span>
      </div>

      <details className="card p-0">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 text-[13px] font-semibold text-ink-950">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-ink-900 text-paper-50">
            <Plus className="h-4 w-4" aria-hidden />
          </span>
          Add a work, edition and copies
          <span className="ml-auto text-[10px] font-normal text-ink-900/35">librarian only</span>
        </summary>
        <div className="border-t border-paper-300 px-5 py-5">
          <ActionForm action={createBookAction} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="new-title" className="label">
                  Title
                </label>
                <input id="new-title" name="title" required maxLength={400} className="input" />
              </div>
              <div>
                <label htmlFor="new-subtitle" className="label">
                  Subtitle
                </label>
                <input id="new-subtitle" name="subtitle" className="input" />
              </div>
              <div>
                <label htmlFor="new-authors" className="label">
                  Authors <span className="font-normal normal-case tracking-normal text-ink-900/35">(comma-separated)</span>
                </label>
                <input id="new-authors" name="authors" required placeholder="Ursula K. Le Guin" className="input" />
              </div>
              <div>
                <label htmlFor="new-subjects" className="label">
                  Subjects <span className="font-normal normal-case tracking-normal text-ink-900/35">(comma-separated)</span>
                </label>
                <input id="new-subjects" name="subjects" required placeholder="Science Fiction, Literature" className="input" />
              </div>
              <div>
                <label htmlFor="new-year" className="label">
                  Publication year
                </label>
                <input id="new-year" name="year" type="number" min={1400} max={2100} className="input" />
              </div>
              <div>
                <label htmlFor="new-publisher" className="label">
                  Publisher
                </label>
                <input id="new-publisher" name="publisher" className="input" />
              </div>
              <div>
                <label htmlFor="new-isbn" className="label">
                  ISBN-13
                </label>
                <input id="new-isbn" name="isbn13" placeholder="9780441478125" className="input font-mono text-[12px]" />
              </div>
              <div>
                <label htmlFor="new-pages" className="label">
                  Pages
                </label>
                <input id="new-pages" name="pages" type="number" min={1} className="input" />
              </div>
              <div>
                <label htmlFor="new-copies" className="label">
                  Copies to create
                </label>
                <input
                  id="new-copies"
                  name="copies"
                  type="number"
                  min={1}
                  max={20}
                  defaultValue={1}
                  required
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="new-callno" className="label">
                  Call number
                </label>
                <input id="new-callno" name="callNo" placeholder="PS-3558" className="input" />
              </div>
              <div>
                <label htmlFor="new-location" className="label">
                  Location
                </label>
                <input id="new-location" name="location" placeholder="Reading Room" className="input" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <SubmitButton className="btn-primary" pendingLabel="Cataloguing…">
                <Plus className="h-4 w-4" aria-hidden />
                Create record
              </SubmitButton>
              <span className="text-[10px] text-ink-900/35">
                ISBN-13 is checksum-validated; a duplicate ISBN is a conflict and links to the
                existing record.
              </span>
            </div>
          </ActionForm>
        </div>
      </details>

      <details className="card p-0">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 text-[13px] font-semibold text-ink-950">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-paper-200 text-ink-900/60">
            <GitMerge className="h-4 w-4" aria-hidden />
          </span>
          Merge duplicate works
          <span className="ml-auto text-[10px] font-normal text-ink-900/35">
            editions and list references move to the primary
          </span>
        </summary>
        <div className="border-t border-paper-300 px-5 py-5">
          <p className="text-[11px] leading-5 text-ink-900/45">
            Find the two record IDs in the table below (shown as <code className="rounded bg-paper-200 px-1">#id</code>).
            The primary keeps its identity; the duplicate is archived and its copies, authors, subjects,
            wishlist entries and list references are reparented. A duplicate with live holds or open loans
            is refused.
          </p>
          <ActionForm action={mergeWorksAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div>
              <label htmlFor="merge-primary" className="label">
                Primary work ID
              </label>
              <input
                id="merge-primary"
                name="primaryId"
                type="number"
                min={1}
                required
                placeholder="e.g. 12"
                className="input py-2"
              />
            </div>
            <div>
              <label htmlFor="merge-duplicate" className="label">
                Duplicate work ID
              </label>
              <input
                id="merge-duplicate"
                name="duplicateId"
                type="number"
                min={1}
                required
                placeholder="e.g. 84"
                className="input py-2"
              />
            </div>
            <SubmitButton
              className="btn-secondary"
              confirmMessage="Merge the duplicate into the primary work? This archives the duplicate and reparents its records."
              pendingLabel="Merging…"
            >
              <GitMerge className="h-4 w-4" aria-hidden />
              Merge
            </SubmitButton>
          </ActionForm>
        </div>
      </details>

      <div className="overflow-x-auto rounded-xl border border-paper-300 bg-paper-50">
        <table className="w-full min-w-[820px] text-left text-[11px]">
          <thead className="bg-paper-200/60 text-[9px] uppercase tracking-[0.1em] text-ink-900/45">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Work</th>
              <th className="hidden px-3 py-2.5 font-semibold md:table-cell">Authors</th>
              <th className="hidden px-3 py-2.5 font-semibold sm:table-cell">Year</th>
              <th className="px-3 py-2.5 text-right font-semibold">Copies</th>
              <th className="px-3 py-2.5 text-right font-semibold">Available</th>
              <th className="px-3 py-2.5 font-semibold">Status</th>
              <th className="px-3 py-2.5 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-paper-300/70">
            {rows.map((row) => (
              <tr key={row.id} className={selected?.id === row.id ? "bg-brass-50/40" : undefined}>
                <td className="max-w-[280px] px-3 py-2.5">
                  <Link
                    href={`/librarian/catalogue?book=${row.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                    className="font-medium text-ink-900 hover:underline"
                  >
                    {row.title}
                  </Link>
                  <p className="mt-0.5 line-clamp-1 text-[9px] text-ink-900/35">
                    #{row.id} · {row.subjects.slice(0, 3).join(" · ")}
                  </p>
                </td>
                <td className="hidden max-w-[200px] truncate px-3 py-2.5 text-ink-900/50 md:table-cell">
                  {row.authors ?? "—"}
                </td>
                <td className="hidden px-3 py-2.5 text-ink-900/45 sm:table-cell">
                  {row.pub_year ?? "—"}
                </td>
                <td className="px-3 py-2.5 text-right text-ink-900/55">{row.copy_count}</td>
                <td className="px-3 py-2.5 text-right">
                  <span
                    className={
                      row.available_count > 0 ? "font-semibold text-moss-700" : "text-clay-600"
                    }
                  >
                    {row.available_count}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  {row.archived_at ? (
                    <span className="pill border-clay-500/20 bg-clay-50 text-clay-600">Archived</span>
                  ) : (
                    <span className="pill border-moss-500/20 bg-moss-50 text-moss-700">Active</span>
                  )}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center justify-end gap-1">
                    <Link href={`/librarian/catalogue/${row.id}/edit`} className="btn-ghost btn-small">
                      <Pencil className="h-3 w-3" aria-hidden />
                      Edit
                    </Link>
                    <Link
                      href={`/librarian/catalogue?book=${row.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
                      className="btn-ghost btn-small"
                    >
                      <BookCopy className="h-3 w-3" aria-hidden />
                      Copies
                    </Link>
                    {!row.archived_at ? (
                      <ActionForm action={archiveBookAction} className="inline">
                        <input type="hidden" name="bookId" value={row.id} />
                        <SubmitButton
                          className="btn-ghost btn-small text-clay-600"
                          ariaLabel={`Archive ${row.title}`}
                          confirmMessage={`Archive “${row.title}”? It will disappear from search; history stays intact.`}
                          pendingLabel="Archiving…"
                        >
                          <Archive className="h-3 w-3" aria-hidden />
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-ink-900/40">
            No catalogue records match that search.
          </p>
        ) : null}
      </div>

      <section className="card p-5">
        <p className="eyebrow">Copies &amp; withdrawal</p>
        <h2 className="display mt-1 text-[20px] font-semibold text-ink-950">
          {selected ? selected.title : "Select a work to see its copies"}
        </h2>
        {selected ? (
          <p className="mt-1 text-[11px] text-ink-900/45">
            {selected.copy_count} physical cop{selected.copy_count === 1 ? "y" : "ies"} across{" "}
            {selected.editions.length} edition{selected.editions.length === 1 ? "" : "s"}. A
            withdrawn copy keeps its loan history.
          </p>
        ) : (
          <p className="mt-1 text-[11px] text-ink-900/45">
            Choose “Copies” on a row above. Withdrawal is soft: the copy becomes
            <strong> withdrawn</strong> and any reservation is released.
          </p>
        )}

        <div className="mt-4 overflow-x-auto rounded-xl border border-paper-300">
          <table className="w-full min-w-[680px] text-left text-[11px]">
            <thead className="bg-paper-200/60 text-[9px] uppercase tracking-[0.1em] text-ink-900/45">
              <tr>
                <th className="px-3 py-2 font-semibold">Barcode</th>
                <th className="px-3 py-2 font-semibold">Format</th>
                <th className="hidden px-3 py-2 font-semibold md:table-cell">Call no.</th>
                <th className="hidden px-3 py-2 font-semibold sm:table-cell">Location</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="px-3 py-2 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-300/70">
              {copies.map((copy) => (
                <tr key={copy.id}>
                  <td className="px-3 py-2 font-mono text-[10px] text-ink-900/65">{copy.barcode}</td>
                  <td className="px-3 py-2 capitalize text-ink-900/50">{copy.format}</td>
                  <td className="hidden px-3 py-2 text-ink-900/40 md:table-cell">{copy.call_no ?? "—"}</td>
                  <td className="hidden px-3 py-2 text-ink-900/40 sm:table-cell">{copy.location ?? "—"}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`pill ${
                        copy.status === "AVAILABLE"
                          ? "border-moss-500/20 bg-moss-50 text-moss-700"
                          : copy.status === "RESERVED"
                            ? "border-brass-500/20 bg-brass-50 text-brass-600"
                            : copy.status === "ON_LOAN"
                              ? "border-ink-900/15 bg-paper-200 text-ink-900/55"
                              : "border-clay-500/20 bg-clay-50 text-clay-600"
                      }`}
                    >
                      {copy.status.replaceAll("_", " ").toLowerCase()}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {copy.status !== "WITHDRAWN" ? (
                      <ActionForm action={withdrawCopyAction} className="inline">
                        <input type="hidden" name="barcode" value={copy.barcode} />
                        <SubmitButton
                          className="btn-ghost btn-small text-clay-600"
                          ariaLabel={`Withdraw ${copy.barcode}`}
                          confirmMessage={`Withdraw copy ${copy.barcode}? It will no longer be loanable.`}
                          pendingLabel="Withdrawing…"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden />
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {selected && copies.length === 0 ? (
            <p className="px-4 py-6 text-center text-[11px] text-ink-900/40">
              This work has no physical copies recorded.
            </p>
          ) : null}
          {!selected ? (
            <p className="px-4 py-6 text-center text-[11px] text-ink-900/40">
              No work selected.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
