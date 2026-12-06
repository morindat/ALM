import { Check, Clock3, XCircle } from "lucide-react";

export function AvailabilityBadge({
  available,
  queue,
  showQueue = true,
}: {
  available: number;
  queue: number;
  showQueue?: boolean;
}) {
  if (available > 0) {
    return (
      <span className="pill border-moss-500/25 bg-moss-50 text-moss-700">
        <Check className="h-3 w-3" aria-hidden />
        {available} available
      </span>
    );
  }
  if (queue > 0 && showQueue) {
    return (
      <span className="pill border-brass-500/25 bg-brass-50 text-brass-600">
        <Clock3 className="h-3 w-3" aria-hidden />
        {queue} waiting
      </span>
    );
  }
  return (
    <span className="pill border-clay-500/20 bg-clay-50 text-clay-600">
      <XCircle className="h-3 w-3" aria-hidden />
      Out of stock
    </span>
  );
}
