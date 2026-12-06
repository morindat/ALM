"use client";

import Link from "next/link";
import { AlertTriangle, RotateCw } from "lucide-react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="wrap flex min-h-[55vh] flex-col items-center justify-center py-16 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-clay-50 text-clay-600">
        <AlertTriangle className="h-6 w-6" aria-hidden />
      </span>
      <p className="eyebrow mt-5">Something went wrong</p>
      <h1 className="display mt-1 text-[30px] font-semibold text-ink-950">
        The page could not be rendered.
      </h1>
      <p className="mt-2 max-w-md text-[13px] leading-6 text-ink-900/50">
        The action may have failed or the database may be unavailable. Writes fail closed, so no
        partial loan or hold should have been created.
      </p>
      {error.digest ? (
        <p className="mt-2 font-mono text-[10px] text-ink-900/30">Reference: {error.digest}</p>
      ) : null}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={reset} className="btn-primary btn-small">
          <RotateCw className="h-3.5 w-3.5" aria-hidden />
          Try again
        </button>
        <Link href="/" className="btn-secondary btn-small">
          Back to the library
        </Link>
      </div>
    </div>
  );
}
