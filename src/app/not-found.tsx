import Link from "next/link";
import { BookX } from "lucide-react";

export default function NotFound() {
  return (
    <div className="wrap flex min-h-[55vh] flex-col items-center justify-center py-16 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-paper-200 text-ink-900/45">
        <BookX className="h-6 w-6" aria-hidden />
      </span>
      <p className="eyebrow mt-5">404</p>
      <h1 className="display mt-1 text-[30px] font-semibold text-ink-950">
        That record is not available.
      </h1>
      <p className="mt-2 max-w-md text-[13px] leading-6 text-ink-900/50">
        The page may have moved, the list may be private, or the book may have been withdrawn. We
        deliberately do not reveal whether a private list exists.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/catalogue" className="btn-primary btn-small">
          Search the catalogue
        </Link>
        <Link href="/lists" className="btn-secondary btn-small">
          Browse reading lists
        </Link>
      </div>
    </div>
  );
}
