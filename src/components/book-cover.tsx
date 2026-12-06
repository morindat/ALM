"use client";

import { useEffect, useState } from "react";

const PALETTES = [
  { from: "#16233A", to: "#3F6C51", ink: "#F7F1E4" },
  { from: "#2E3A2F", to: "#7A8B62", ink: "#FBF6EC" },
  { from: "#5A2E2A", to: "#B4832F", ink: "#FFF8EB" },
  { from: "#20303B", to: "#5C7B8A", ink: "#F4F1E8" },
  { from: "#3E2A45", to: "#8A6A8F", ink: "#FBF3EC" },
  { from: "#4A3B22", to: "#A98446", ink: "#FFF9EF" },
];

function hash(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) h = (h * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function BookCover({
  title,
  author,
  coverUrl,
  className = "",
  size = "md",
}: {
  title: string;
  author?: string | null;
  coverUrl?: string | null;
  className?: string;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [coverUrl]);

  const palette = PALETTES[hash(title) % PALETTES.length];
  const titleSize =
    size === "lg"
      ? "text-[19px] leading-[1.15]"
      : size === "md"
        ? "text-[13px] leading-tight"
        : size === "sm"
          ? "text-[10px] leading-tight"
          : "text-[8px] leading-tight";
  const padding = size === "lg" ? "p-5" : size === "md" ? "p-3" : "p-2";

  return (
    <div
      className={`relative aspect-[2/3] w-full overflow-hidden rounded-md bg-ink-800 shadow-[0_10px_24px_-12px_rgba(16,26,43,0.55)] ring-1 ring-black/10 ${className}`}
    >
      <div
        className={`absolute inset-0 flex flex-col justify-between ${padding}`}
        style={{
          background: `linear-gradient(145deg, ${palette.from} 0%, ${palette.to} 100%)`,
          color: palette.ink,
        }}
      >
        <span
          className="pointer-events-none absolute inset-y-0 left-0 w-[7%] opacity-30"
          style={{ background: "linear-gradient(90deg, rgba(0,0,0,0.45), transparent)" }}
        />
        <span className="text-[7px] font-semibold uppercase tracking-[0.24em] opacity-60">
          Ashoka Library
        </span>
        <span className={`display font-semibold ${titleSize}`}>{title}</span>
        <span className="text-[7px] uppercase tracking-[0.14em] opacity-70">
          {author?.split(",")[0] ?? "Catalogue"}
        </span>
      </div>

      {coverUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={coverUrl}
          alt={`Cover of ${title}`}
          loading="lazy"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-md ring-1 ring-inset ring-white/10"
      />
    </div>
  );
}
