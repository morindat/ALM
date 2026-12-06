import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, KeyRound, ShieldCheck } from "lucide-react";
import { auth, demoEnabled, googleConfigured } from "@/lib/auth";
import { signInWithGoogleAction } from "@/actions/auth";
import { DemoSignIn } from "@/components/demo-sign-in";
import { BookCover } from "@/components/book-cover";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.23 1.4-1.7 4.1-5.4 4.1a6.2 6.2 0 0 1 0-12.4c1.8 0 3 .8 3.7 1.4l2.6-2.5C16.7 3.2 14.6 2.2 12 2.2a9.8 9.8 0 1 0 0 19.6c5.7 0 9.4-4 9.4-9.6 0-.7-.1-1.2-.2-2H12Z"
      />
      <path fill="#34A853" d="M3.9 7.3 7.1 9.6A6.2 6.2 0 0 1 12 6.2c1.8 0 3 .8 3.7 1.4l2.6-2.5C16.7 3.2 14.6 2.2 12 2.2c-3.8 0-7.1 2.1-8.1 5.1Z" />
      <path fill="#FBBC05" d="M12 21.8c2.6 0 4.8-1 6.4-2.6l-2.9-2.3c-.8.6-1.9 1-3.5 1-2.8 0-5.2-1.9-6-4.5l-3.3 2.5c1.5 3.3 4.8 5.9 9.3 5.9Z" />
      <path fill="#4285F4" d="M21.4 12.2c0-.7-.1-1.2-.2-2H12v3.9h5.4c-.3 1.4-1.1 2.4-2.1 3l2.9 2.3c1.7-1.6 3.2-4.2 3.2-7.2Z" />
    </svg>
  );
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const session = await auth();
  const params = await searchParams;
  const next = params.next?.startsWith("/") ? params.next : "/catalogue";
  if (session?.user?.id) redirect(next);

  return (
    <div className="wrap grid gap-10 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-16">
      <section className="relative order-2 hidden lg:order-1 lg:block">
        <div className="ink-panel relative overflow-hidden rounded-[28px] border border-paper-300 bg-ink-900 p-9 text-paper-50 shadow-lift">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.16]"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, rgba(255,253,248,0.65) 1px, transparent 0)",
              backgroundSize: "18px 18px",
            }}
          />
          <div className="relative">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-paper-200/55">
              Ashoka University Library
            </p>
            <h1 className="display mt-5 max-w-md text-[38px] font-semibold leading-[1.08] text-balance">
              A library that remembers what you read.
            </h1>
            <p className="mt-4 max-w-sm text-[14px] leading-6 text-paper-200/65">
              Search the catalogue, join a fair queue for a book that is out, and keep the reading
              lists that matter to you — course lists, group collections, private piles.
            </p>

            <div className="mt-9 flex items-end gap-4">
              <div className="w-[82px] rotate-[-5deg]">
                <BookCover title="A Theory of Justice" author="John Rawls" size="sm" />
              </div>
              <div className="w-[92px] -translate-y-3">
                <BookCover title="The Left Hand of Darkness" author="Ursula K. Le Guin" size="sm" />
              </div>
              <div className="w-[78px] rotate-[6deg]">
                <BookCover title="Orientalism" author="Edward W. Said" size="sm" />
              </div>
            </div>

            <blockquote className="mt-9 border-l border-brass-400/40 pl-4 text-[13px] italic leading-6 text-paper-200/60">
              “A library is not a luxury but one of the necessities of life.”
              <footer className="mt-2 not-italic text-[10px] uppercase tracking-[0.16em] text-paper-200/35">
                Henry Ward Beecher
              </footer>
            </blockquote>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3 text-center">
          {[
            { value: "109", label: "works catalogued" },
            { value: "245", label: "physical copies" },
            { value: "86", label: "live queue places" },
          ].map((stat) => (
            <div key={stat.label} className="surface-muted px-2 py-3">
              <p className="display text-[20px] font-semibold text-ink-950">{stat.value}</p>
              <p className="mt-0.5 text-[9px] uppercase tracking-[0.12em] text-ink-900/40">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="order-1 lg:order-2">
        <Link href="/" className="mb-8 inline-flex items-center gap-1.5 text-[12px] text-ink-900/50 hover:text-ink-900">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Back to the library
        </Link>

        <div className="card card-pad sm:p-8">
          <p className="eyebrow">Member sign-in</p>
          <h2 className="display mt-1.5 text-[30px] font-semibold leading-tight text-ink-950">
            Welcome back.
          </h2>
          <p className="mt-2 text-[13px] leading-6 text-ink-900/55">
            Sign in with your Ashoka Google account to borrow, hold, and build reading lists.
          </p>

          {params.error ? (
            <p className="mt-5 flex items-start gap-2 rounded-xl border border-clay-500/20 bg-clay-50 px-3 py-2 text-[12px] text-clay-600">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {params.error === "AccessDenied"
                ? "That account is not permitted to sign in. Use your institutional address."
                : "That sign-in could not be completed. Please try again."}
            </p>
          ) : null}

          {googleConfigured ? (
            <form action={signInWithGoogleAction} className="mt-6">
              <button type="submit" className="btn-primary w-full py-3">
                <GoogleIcon />
                Continue with Google
              </button>
              <p className="mt-2 text-center text-[10px] text-ink-900/35">
                Only <code className="rounded bg-paper-200/70 px-1">@ashoka.edu.in</code> Google
                accounts are accepted.
              </p>
            </form>
          ) : (
            <div className="mt-6 rounded-xl border border-brass-500/25 bg-brass-50/70 px-4 py-3.5">
              <p className="flex items-center gap-2 text-[12px] font-semibold text-brass-600">
                <KeyRound className="h-3.5 w-3.5" aria-hidden />
                Google sign-in is not configured
              </p>
              <p className="mt-1.5 text-[11px] leading-5 text-ink-900/55">
                Add <code className="rounded bg-paper-50 px-1">AUTH_GOOGLE_ID</code> and{" "}
                <code className="rounded bg-paper-50 px-1">AUTH_GOOGLE_SECRET</code> to{" "}
                <code className="rounded bg-paper-50 px-1">.env.local</code>, then restart. The
                demo accounts below work without credentials.
              </p>
            </div>
          )}

          {demoEnabled ? (
            <div className="mt-6">
              <DemoSignIn next={next} />
            </div>
          ) : null}

          <p className="mt-6 border-t border-paper-300 pt-4 text-[10px] leading-4 text-ink-900/35">
            New Google accounts are created with the <strong>Student</strong> role. Your seeded
            librarian address keeps the <strong>Librarian</strong> role. The librarian console is
            at <code className="rounded bg-paper-200/70 px-1">/librarian</code> and appears in the
            top navigation once you are signed in as a librarian.
          </p>
        </div>
      </section>
    </div>
  );
}
