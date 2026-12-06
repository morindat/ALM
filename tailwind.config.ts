import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "rgb(var(--ink-950) / <alpha-value>)",
          900: "rgb(var(--ink-900) / <alpha-value>)",
          800: "rgb(var(--ink-800) / <alpha-value>)",
          700: "rgb(var(--ink-700) / <alpha-value>)",
        },
        paper: {
          50: "rgb(var(--paper-50) / <alpha-value>)",
          100: "rgb(var(--paper-100) / <alpha-value>)",
          200: "rgb(var(--paper-200) / <alpha-value>)",
          300: "rgb(var(--paper-300) / <alpha-value>)",
        },
        moss: {
          50: "rgb(var(--moss-50) / <alpha-value>)",
          100: "rgb(var(--moss-100) / <alpha-value>)",
          500: "rgb(var(--moss-500) / <alpha-value>)",
          600: "rgb(var(--moss-600) / <alpha-value>)",
          700: "rgb(var(--moss-700) / <alpha-value>)",
        },
        clay: {
          50: "rgb(var(--clay-50) / <alpha-value>)",
          500: "rgb(var(--clay-500) / <alpha-value>)",
          600: "rgb(var(--clay-600) / <alpha-value>)",
        },
        brass: {
          50: "rgb(var(--brass-50) / <alpha-value>)",
          400: "rgb(var(--brass-400) / <alpha-value>)",
          500: "rgb(var(--brass-500) / <alpha-value>)",
          600: "rgb(var(--brass-600) / <alpha-value>)",
        },
      },
      fontFamily: {
        display: [
          "Iowan Old Style",
          "Palatino Linotype",
          "Palatino",
          "Georgia",
          "ui-serif",
          "serif",
        ],
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16,26,43,0.04), 0 8px 24px -16px rgba(16,26,43,0.25)",
        lift: "0 2px 4px rgba(16,26,43,0.06), 0 18px 40px -20px rgba(16,26,43,0.35)",
      },
      borderRadius: {
        xl2: "1rem",
      },
    },
  },
  plugins: [],
};

export default config;
