import Link from "next/link";
import { ArrowLeft, ListChecks } from "lucide-react";
import { requireActor } from "@/lib/auth";
import { ListMetaForm } from "@/components/list-meta-form";

export default async function NewListPage() {
  const actor = await requireActor("/lists/new");

  return (
    <div className="wrap py-9">
      <Link
        href="/lists"
        className="inline-flex items-center gap-1.5 text-[12px] text-ink-900/45 hover:text-ink-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Reading lists
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div>
          <p className="eyebrow">New reading list</p>
          <h1 className="display mt-1.5 text-[32px] font-semibold text-ink-950">
            Start a shelf.
          </h1>
          <p className="mt-2 max-w-xl text-[13px] leading-6 text-ink-900/55">
            Give the list a title and an audience. You can add books, invite collaborators and
            change the order after it is created. Lists default to private.
          </p>

          <div className="card card-pad mt-6">
            <ListMetaForm />
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-brass-500/20 bg-brass-50/60 p-5">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-brass-600">
              <ListChecks className="h-3.5 w-3.5" aria-hidden />
              What a list can be
            </p>
            <ul className="mt-3 space-y-2.5 text-[12px] leading-5 text-ink-900/60">
              <li>
                <strong className="text-ink-900/80">Course</strong> — an authoritative reading list
                for a section, with a course code and term.
              </li>
              <li>
                <strong className="text-ink-900/80">Thematic</strong> — a reading group, a
                departmental collection, a “best of” shelf.
              </li>
              <li>
                <strong className="text-ink-900/80">Personal</strong> — a private pile by the bed,
                with no audience beyond you.
              </li>
            </ul>
          </div>
          <div className="rounded-xl border border-paper-300 bg-paper-50 p-4 text-[11px] leading-5 text-ink-900/45">
            Signed in as <strong className="text-ink-900/70">{actor.name}</strong>. You will be the
            owner: only you can change visibility or delete the list.
          </div>
        </aside>
      </div>
    </div>
  );
}
