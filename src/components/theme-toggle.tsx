"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggleTheme() {
    const root = document.documentElement;
    const dark = root.classList.toggle("dark");
    root.style.colorScheme = dark ? "dark" : "light";
    try {
      localStorage.setItem("ashoka-theme", dark ? "dark" : "light");
    } catch {
      // Storage can be unavailable in private contexts; the class still works.
    }
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="grid h-8 w-8 place-items-center rounded-full text-ink-900/45 transition hover:bg-paper-200 hover:text-ink-900"
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
    >
      <Moon className="h-4 w-4 dark:hidden" aria-hidden />
      <Sun className="hidden h-4 w-4 dark:block" aria-hidden />
    </button>
  );
}
