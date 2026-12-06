import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function Pagination({
  nextHref,
}: {
  nextHref: string | null;
}) {
  if (!nextHref) return null;

  return (
    <nav aria-label="More catalogue results" className="mt-8 flex justify-center">
      <Link href={nextHref} className="btn-secondary btn-small">
        More results
        <ChevronRight className="h-3.5 w-3.5" aria-hidden />
      </Link>
    </nav>
  );
}
