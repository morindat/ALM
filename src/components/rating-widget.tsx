"use client";

import { useActionState } from "react";
import { Star } from "lucide-react";
import { rateBookAction } from "@/actions/library";

export function RatingWidget({
  bookId,
  current,
  average,
  count,
}: {
  bookId: number;
  current: number | null;
  average: number | null;
  count: number;
}) {
  const [state, formAction] = useActionState(rateBookAction, { ok: null });

  return (
    <form action={formAction} className="mt-3">
      <input type="hidden" name="bookId" value={bookId} />
      <div className="flex items-center gap-2">
        <div className="flex items-center" role="group" aria-label="Rate this book">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="submit"
              name="rating"
              value={value}
              aria-label={`Rate ${value} out of 5`}
              className="rounded-md p-0.5 text-brass-500 transition hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-brass-500"
            >
              <Star
                className={`h-4 w-4 ${
                  current != null && current >= value ? "fill-brass-400" : "fill-transparent"
                }`}
                aria-hidden
              />
            </button>
          ))}
        </div>
        <span className="text-[11px] text-ink-900/45">
          {average != null ? `${average.toFixed(1)} · ${count} rating${count === 1 ? "" : "s"}` : "No ratings yet"}
        </span>
      </div>
      {state.message ? (
        <p role="status" className={`mt-1 text-[11px] ${state.ok ? "text-moss-700" : "text-clay-600"}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
