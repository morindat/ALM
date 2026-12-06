import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, Info } from "lucide-react";
import { getBookDetail } from "@/server/catalogue";
import { updateBookAction } from "@/actions/catalogue";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { CoverUpload } from "@/components/cover-upload";

export default async function EditWorkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bookId = Number(id);
  if (!Number.isFinite(bookId)) notFound();

  const book = await getBookDetail(bookId, null);
  if (!book) notFound();

  return (
    <div className="space-y-6">
      <Link
        href={`/librarian/catalogue?book=${book.id}`}
        className="inline-flex items-center gap-1.5 text-[12px] text-ink-900/45 hover:text-ink-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Back to the catalogue
      </Link>

      <div className="flex flex-col gap-3 border-b border-paper-300 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Catalogue authority</p>
          <h2 className="display mt-1 text-[26px] font-semibold text-ink-950">Edit work</h2>
          <p className="mt-1.5 text-[12px] text-ink-900/50">
            #{book.id} · {book.title}
          </p>
        </div>
        <Link href={`/books/${book.id}`} className="btn-secondary btn-small">
          <BookOpen className="h-3.5 w-3.5" aria-hidden />
          View public record
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
        <div className="card p-5 sm:p-6">
          <ActionForm action={updateBookAction} className="space-y-4">
            <input type="hidden" name="bookId" value={book.id} />

            <div>
              <label htmlFor="work-title" className="label">
                Title
              </label>
              <input
                id="work-title"
                name="title"
                required
                maxLength={400}
                defaultValue={book.title}
                className="input"
              />
            </div>

            <div>
              <label htmlFor="work-subtitle" className="label">
                Subtitle
              </label>
              <input
                id="work-subtitle"
                name="subtitle"
                maxLength={400}
                defaultValue={book.subtitle ?? ""}
                className="input"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="work-authors" className="label">
                  Authors
                </label>
                <input
                  id="work-authors"
                  name="authors"
                  required
                  defaultValue={book.authors ?? ""}
                  className="input"
                />
                <p className="mt-1 text-[10px] text-ink-900/35">Separate multiple authors with commas.</p>
              </div>
              <div>
                <label htmlFor="work-subjects" className="label">
                  Subjects
                </label>
                <input
                  id="work-subjects"
                  name="subjects"
                  required
                  defaultValue={book.subjects.join(", ")}
                  className="input"
                />
                <p className="mt-1 text-[10px] text-ink-900/35">Separate subjects with commas.</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="work-year" className="label">
                  Publication year
                </label>
                <input
                  id="work-year"
                  name="year"
                  type="number"
                  min={1400}
                  max={2100}
                  defaultValue={book.pub_year ?? ""}
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="work-language" className="label">
                  Language
                </label>
                <input
                  id="work-language"
                  name="language"
                  maxLength={12}
                  defaultValue={book.language}
                  className="input"
                />
              </div>
            </div>

            <div>
              <label htmlFor="work-description" className="label">
                Description
              </label>
              <textarea
                id="work-description"
                name="description"
                rows={5}
                maxLength={5000}
                defaultValue={book.description ?? ""}
                placeholder="A short catalogue note. Search covers title, authors and subjects; this text is editorial."
                className="textarea"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <SubmitButton className="btn-primary" pendingLabel="Saving…">
                Save changes
              </SubmitButton>
              <Link href={`/librarian/catalogue?book=${book.id}`} className="btn-secondary">
                Cancel
              </Link>
            </div>
          </ActionForm>
        </div>

        <aside className="space-y-4">
          <CoverUpload bookId={book.id} currentCoverUrl={book.cover_url} />
          <div className="rounded-2xl border border-brass-500/20 bg-brass-50/60 p-5">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-brass-600">
              <Info className="h-3.5 w-3.5" aria-hidden />
              What this changes
            </p>
            <p className="mt-2 text-[11px] leading-5 text-ink-900/55">
              Work-level metadata, authors, subjects and the search vector. Editions, ISBNs and
              physical copies are managed separately so a correction here cannot silently rewrite
              copy history.
            </p>
          </div>
          <div className="rounded-xl border border-paper-300 bg-paper-50 p-4 text-[10px] leading-4 text-ink-900/40">
            Every save writes an audit entry with before/after values. The search index is
            regenerated by trigger in the same transaction.
          </div>
        </aside>
      </div>
    </div>
  );
}
