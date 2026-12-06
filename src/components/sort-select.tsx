"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function SortSelect({
  value,
  options,
  param = "sort",
  label = "Sort",
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  param?: string;
  label?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <label className="flex items-center gap-2 text-[11px] text-ink-900/45">
      <span className="hidden sm:inline">{label}</span>
      <select
        value={value}
        onChange={(event) => {
          const params = new URLSearchParams(searchParams.toString());
          params.set(param, event.target.value);
          params.delete("page");
          router.push(`${pathname}?${params.toString()}`);
        }}
        className="rounded-full border border-paper-300 bg-paper-50 px-3 py-1.5 text-[12px] font-medium text-ink-900 focus:border-brass-500 focus:outline-none focus:ring-2 focus:ring-brass-500/20"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
