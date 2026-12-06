import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-paper-300/80 bg-paper-50/60">
      <div className="wrap grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ink-900 font-display text-base leading-none text-paper-50">
              A
            </span>
            <span className="display whitespace-nowrap text-lg font-semibold">Ashoka Library</span>
          </div>
          <p className="mt-4 max-w-sm text-[13px] leading-6 text-ink-900/60">
            Holdings, demand and curation in one place: a catalogue that counts copies,
            queues that are fair, and reading lists with an owner and an audience.
          </p>
          <p className="mt-4 text-[11px] text-ink-900/40">
            Catalogue metadata and covers from the{" "}
            <a
              href="https://openlibrary.org/developers/api"
              target="_blank"
              rel="noreferrer"
              className="link"
            >
              Open Library API
            </a>
            . Member accounts, loans and lists are synthetic.
          </p>
        </div>

        <div>
          <p className="eyebrow">Explore</p>
          <ul className="mt-4 space-y-2 text-[13px] text-ink-900/70">
            <li>
              <Link href="/catalogue" className="hover:text-ink-900 hover:underline">
                Search the catalogue
              </Link>
            </li>
            <li>
              <Link href="/catalogue?available=true" className="hover:text-ink-900 hover:underline">
                Available now
              </Link>
            </li>
            <li>
              <Link href="/lists" className="hover:text-ink-900 hover:underline">
                Browse reading lists
              </Link>
            </li>
            <li>
              <Link href="/me" className="hover:text-ink-900 hover:underline">
                My library
              </Link>
            </li>
            <li>
              <Link href="/librarian" className="hover:text-ink-900 hover:underline">
                Librarian console
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="eyebrow">The project</p>
          <ul className="mt-4 space-y-2 text-[13px] text-ink-900/70">
            <li>CS-3810 · Design Practices in Computer Science</li>
            <li>Assignment 4 &amp; 5 implementation</li>
            <li>Team PY · Ashoka University</li>
            <li>
              <span className="text-ink-900/40">PostgreSQL · Next.js · Auth.js</span>
            </li>
          </ul>
        </div>
      </div>
      <div className="wrap flex flex-col gap-2 border-t border-paper-300/70 py-5 text-[11px] text-ink-900/40 sm:flex-row sm:items-center sm:justify-between">
        <p>© {new Date().getFullYear()} Ashoka Library — a course project, not an official service.</p>
        <p>Built for readers, librarians and the occasional queue.</p>
      </div>
    </footer>
  );
}
