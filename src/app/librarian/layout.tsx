import { requireLibrarian } from "@/lib/auth";
import { LibrarianNav } from "@/components/librarian-nav";

export default async function LibrarianLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireLibrarian("/librarian");

  return (
    <div className="wrap py-8">
      <div className="mb-6 flex flex-col gap-3 border-b border-paper-300 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Librarian console</p>
          <h1 className="display mt-1 text-[28px] font-semibold text-ink-950">
            Circulation &amp; catalogue
          </h1>
        </div>
        <p className="text-[11px] text-ink-900/55">
          Signed in as <strong className="text-ink-900/75">{actor.name}</strong> · every privileged
          mutation is audited
        </p>
      </div>

      <div className="mb-5 lg:hidden">
        <LibrarianNav />
      </div>

      <div className="grid min-w-0 gap-7 lg:grid-cols-[190px_1fr] lg:gap-8 2xl:grid-cols-[230px_1fr]">
        <aside className="hidden min-w-0 lg:block">
          <div className="sticky top-24 min-w-0">
            <LibrarianNav />
            <div className="mt-4 rounded-xl border border-paper-300 bg-paper-50 p-3.5">
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-900/50">
                Reminder
              </p>
              <p className="mt-1.5 text-[10px] leading-4 text-ink-900/55">
                Issue and return are single transactions. If a copy is reserved for a queue head,
                it cannot be issued to anyone else.
              </p>
            </div>
          </div>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
