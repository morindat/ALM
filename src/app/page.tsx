import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Layers3,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { getActor } from "@/lib/auth";
import { getCatalogueStats, getNewArrivals, getPopularBooks } from "@/server/catalogue";
import { recommendFor } from "@/server/discovery";
import { discoverLists } from "@/server/lists";
import { BookCard } from "@/components/book-card";
import { BookCover } from "@/components/book-cover";
import { ListCard } from "@/components/list-card";

const SUBJECTS = [
  "Literature",
  "History",
  "Philosophy",
  "Political Theory",
  "Computer Science",
  "Science Fiction",
  "Economics",
  "Physics",
  "Mathematics",
  "Sociology",
  "Art History",
  "Poetry",
];

export default async function HomePage() {
  const actor = await getActor();
  const [stats, newArrivals, popular, lists] = await Promise.all([
    getCatalogueStats(),
    getNewArrivals(6),
    getPopularBooks(6),
    discoverLists(actor?.id ?? null),
  ]);
  const recommendations = actor ? await recommendFor(actor.id, 5) : null;

  const heroBooks = [...newArrivals.slice(0, 3), ...popular.slice(0, 2)].filter(
    (book, index, all) => all.findIndex((candidate) => candidate.id === book.id) === index,
  );

  return (
    <>
      <section className="relative overflow-hidden">
        <div className="wrap grid items-center gap-12 py-12 sm:py-16 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10 lg:py-20">
          <div className="animate-rise">
            <p className="eyebrow flex items-center gap-2">
              <span className="h-px w-8 bg-brass-500/60" />
              The Ashoka University Library
            </p>
            <h1 className="display mt-4 max-w-2xl text-balance text-[42px] font-semibold leading-[1.02] tracking-[-0.02em] text-ink-950 sm:text-[54px] lg:text-[62px]">
              Find the next book,
              <span className="block italic text-ink-800">not just the next record.</span>
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-[15px] leading-7 text-ink-900/60">
              Search a catalogue that counts every copy, join a queue that tells you where you
              stand, and build reading lists with the people you read with.
            </p>

            <form action="/catalogue" method="get" role="search" className="mt-7 max-w-xl">
              <div className="flex items-center gap-2 rounded-2xl border border-paper-300 bg-paper-50 p-1.5 shadow-card focus-within:border-brass-500 focus-within:ring-2 focus-within:ring-brass-500/15">
                <Search className="ml-3 h-5 w-5 shrink-0 text-ink-900/35" aria-hidden />
                <input
                  type="search"
                  name="q"
                  placeholder="Search a title, an author, or a subject…"
                  aria-label="Search the catalogue"
                  className="min-w-0 flex-1 border-0 bg-transparent py-2.5 text-[14px] text-ink-900 placeholder:text-ink-900/35 focus:outline-none"
                />
                <button type="submit" className="btn-primary shrink-0">
                  Search
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </form>

            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-900/35">
                Browse
              </span>
              {SUBJECTS.slice(0, 6).map((subject) => (
                <Link
                  key={subject}
                  href={`/catalogue?subject=${encodeURIComponent(subject)}`}
                  className="rounded-full border border-paper-300 bg-paper-50/70 px-2.5 py-1 text-[11px] text-ink-900/60 transition hover:border-brass-500/40 hover:text-ink-900"
                >
                  {subject}
                </Link>
              ))}
              <Link href="/catalogue" className="px-2 text-[11px] font-medium text-ink-900/45 hover:text-ink-900">
                all subjects →
              </Link>
            </div>

            <dl className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-paper-300 pt-5">
              {[
                { value: stats.works, label: "works" },
                { value: stats.copies, label: "copies on shelves" },
                { value: stats.liveHolds, label: "live queue places" },
              ].map((stat) => (
                <div key={stat.label}>
                  <dt className="text-[10px] uppercase tracking-[0.12em] text-ink-900/35">
                    {stat.label}
                  </dt>
                  <dd className="display mt-1 text-[26px] font-semibold leading-none text-ink-950">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative mx-auto hidden h-[420px] w-full max-w-lg lg:block" aria-hidden>
            <div className="absolute left-1/2 top-1/2 h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brass-400/10 blur-2xl" />
            {heroBooks.slice(0, 5).map((book, index) => {
              const positions = [
                "left-[4%] top-[12%] w-[132px] rotate-[-8deg] z-20",
                "left-[30%] top-[2%] w-[146px] rotate-[3deg] z-30",
                "right-[6%] top-[16%] w-[128px] rotate-[9deg] z-10",
                "left-[18%] top-[48%] w-[118px] rotate-[5deg] z-10",
                "right-[20%] top-[44%] w-[138px] rotate-[-4deg] z-20",
              ];
              return (
                <div
                  key={book.id}
                  className={`absolute overflow-hidden rounded-md transition duration-300 hover:-translate-y-1 hover:rotate-0 ${positions[index]}`}
                >
                  <BookCover
                    title={book.title}
                    author={book.authors}
                    coverUrl={book.cover_url}
                    size="sm"
                  />
                </div>
              );
            })}
            <div className="absolute bottom-[2%] left-[2%] z-40 w-[230px] -rotate-2 rounded-xl border border-paper-300 bg-paper-50/95 p-3.5 shadow-lift backdrop-blur">
              <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-brass-600">
                <Clock3 className="h-3 w-3" /> In demand
              </p>
              <p className="display mt-1.5 line-clamp-2 text-[14px] font-semibold leading-snug text-ink-950">
                {popular[0]?.title ?? "The Left Hand of Darkness"}
              </p>
              <p className="mt-1 text-[10px] text-ink-900/50">
                {popular[0]?.queue_length ?? 0} waiting · {popular[0]?.available_count ?? 0} available
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-paper-300/70 bg-paper-50/50">
        <div className="wrap grid gap-px py-0 sm:grid-cols-3">
          {[
            {
              icon: <CheckCircle2 className="h-4 w-4" />,
              title: "Availability is a count",
              text: "Every result says how many physical copies are on the shelf right now — never a vague flag.",
            },
            {
              icon: <Users className="h-4 w-4" />,
              title: "Queues that are fair",
              text: "A hold gets a stable place in a first-come queue. Cancel and the people behind you move up.",
            },
            {
              icon: <Layers3 className="h-4 w-4" />,
              title: "Lists with an audience",
              text: "Private, unlisted, institution or public. Owners choose; collaborators edit; viewers read.",
            },
          ].map((feature) => (
            <div key={feature.title} className="flex gap-3 py-6 sm:px-6">
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-paper-200 text-ink-900/60">
                {feature.icon}
              </span>
              <div>
                <h2 className="text-[13px] font-semibold text-ink-950">{feature.title}</h2>
                <p className="mt-1 text-[11px] leading-5 text-ink-900/50">{feature.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {recommendations && recommendations.items.length > 0 ? (
        <section className="wrap pt-14">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" aria-hidden />
                {recommendations.coldStart ? "A place to start" : "For you"}
              </p>
              <h2 className="display mt-1 text-[26px] font-semibold text-ink-950">
                {recommendations.coldStart
                  ? "Popular with Ashoka readers"
                  : "Because of what you have been reading"}
              </h2>
            </div>
            <Link href="/me" className="text-[12px] text-ink-900/50 hover:text-ink-900">
              My library →
            </Link>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {recommendations.items.slice(0, 5).map((recommendation) => (
              <BookCard
                key={recommendation.book.id}
                book={recommendation.book}
                reason={recommendation.reason}
                variant="grid"
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="wrap pt-14">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Newly catalogued</p>
            <h2 className="display mt-1 text-[26px] font-semibold text-ink-950">
              Just arrived on the shelves
            </h2>
          </div>
          <Link
            href="/catalogue?sort=newest"
            className="text-[12px] text-ink-900/50 hover:text-ink-900"
          >
            View the catalogue →
          </Link>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {newArrivals.slice(0, 6).map((book) => (
            <BookCard key={book.id} book={book} variant="row" />
          ))}
        </div>
      </section>

      <section className="wrap pt-14">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Borrowed most this term</p>
            <h2 className="display mt-1 text-[26px] font-semibold text-ink-950">
              What the community is reading
            </h2>
          </div>
          <Link
            href="/catalogue?sort=availability"
            className="text-[12px] text-ink-900/50 hover:text-ink-900"
          >
            Browse available →
          </Link>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {popular.slice(0, 6).map((book) => (
            <BookCard key={book.id} book={book} variant="row" />
          ))}
        </div>
      </section>

      <section className="wrap pt-14">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Reading lists</p>
            <h2 className="display mt-1 text-[26px] font-semibold text-ink-950">
              Shelves other people have made
            </h2>
          </div>
          <Link href="/lists" className="text-[12px] text-ink-900/50 hover:text-ink-900">
            All lists →
          </Link>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lists.slice(0, 3).map((list) => (
            <ListCard key={list.id} list={list} />
          ))}
        </div>
      </section>

      <section className="wrap pt-16">
        <div className="ink-panel relative overflow-hidden rounded-[24px] bg-ink-900 px-7 py-10 text-paper-50 sm:px-10">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-brass-400/15 blur-2xl"
          />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-paper-200/45">
                A shared shelf
              </p>
              <h2 className="display mt-2 max-w-xl text-[26px] font-semibold leading-tight text-balance">
                Start a list for a course, a reading group, or just the next five books you mean to
                read.
              </h2>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link href="/lists/new" className="btn bg-paper-50 text-ink-900 hover:bg-paper-200">
                Create a list
              </Link>
              <Link href="/lists" className="btn border border-paper-50/20 text-paper-50 hover:bg-paper-50/10">
                Explore lists
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
