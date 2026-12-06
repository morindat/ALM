"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { createListAction, updateListAction } from "@/actions/lists";
import { VISIBILITY_LABELS, LIST_KIND_LABELS, type Visibility } from "@/lib/authz";
import type { ListKind } from "@/server/lists";

interface ListFormValues {
  id: number;
  title: string;
  description: string | null;
  list_kind: ListKind;
  visibility: Visibility;
  course_code: string | null;
  term: string | null;
}

const KIND_OPTIONS = Object.entries(LIST_KIND_LABELS) as Array<[keyof typeof LIST_KIND_LABELS, string]>;
const VISIBILITY_OPTIONS = Object.entries(VISIBILITY_LABELS) as Array<[Visibility, string]>;

export function ListMetaForm({ list }: { list?: ListFormValues }) {
  const [state, formAction] = useActionState(
    list ? updateListAction : createListAction,
    { ok: null },
  );

  return (
    <form action={formAction} className="space-y-5">
      {list ? <input type="hidden" name="listId" value={list.id} /> : null}

      <div>
        <label htmlFor="list-title" className="label">
          Title
        </label>
        <input
          id="list-title"
          name="title"
          required
          maxLength={120}
          defaultValue={list?.title ?? ""}
          placeholder="e.g. Modern Political Thought"
          className="input"
        />
      </div>

      <div>
        <label htmlFor="list-description" className="label">
          Description <span className="font-normal normal-case tracking-normal text-ink-900/35">(optional)</span>
        </label>
        <textarea
          id="list-description"
          name="description"
          maxLength={2000}
          defaultValue={list?.description ?? ""}
          rows={3}
          placeholder="What is this list for, and who is it for?"
          className="textarea"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="list-kind" className="label">
            List type
          </label>
          <select id="list-kind" name="listKind" defaultValue={list?.list_kind ?? "PERSONAL"} className="select">
            {KIND_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="list-visibility" className="label">
            Who can see it
          </label>
          <select
            id="list-visibility"
            name="visibility"
            defaultValue={list?.visibility ?? "PRIVATE"}
            className="select"
          >
            {VISIBILITY_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="list-course" className="label">
            Course code <span className="font-normal normal-case tracking-normal text-ink-900/35">(for course lists)</span>
          </label>
          <input
            id="list-course"
            name="courseCode"
            maxLength={40}
            defaultValue={list?.course_code ?? ""}
            placeholder="POL-201"
            className="input"
          />
        </div>
        <div>
          <label htmlFor="list-term" className="label">
            Term
          </label>
          <input
            id="list-term"
            name="term"
            maxLength={40}
            defaultValue={list?.term ?? ""}
            placeholder="Monsoon 2026"
            className="input"
          />
        </div>
      </div>

      <div className="rounded-xl border border-paper-300 bg-paper-100/70 px-4 py-3 text-[11px] leading-5 text-ink-900/55">
        <p>
          <strong className="text-ink-900/70">Private</strong> — owner and invited collaborators only;
          never listed. <strong className="text-ink-900/70">Unlisted</strong> — anyone with the link,
          not searchable. <strong className="text-ink-900/70">Institution</strong> — any signed-in
          member, listed. <strong className="text-ink-900/70">Public</strong> — anyone, including
          visitors, listed.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-primary">
          {list ? "Save list settings" : "Create list and add books"}
        </button>
        {state.message ? (
          <span
            role="status"
            className={`flex items-center gap-1.5 text-[12px] ${
              state.ok ? "text-moss-700" : "text-clay-600"
            }`}
          >
            {state.ok ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <AlertCircle className="h-3.5 w-3.5" aria-hidden />
            )}
            {state.message}
          </span>
        ) : null}
      </div>
    </form>
  );
}
