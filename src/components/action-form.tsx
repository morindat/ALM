"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { ActionState } from "@/actions/types";

export function ActionForm({
  action,
  children,
  className = "",
  messageClassName = "",
  hideSuccess = false,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  messageClassName?: string;
  hideSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, { ok: null });
  const showMessage = Boolean(state.message) && (!hideSuccess || !state.ok);

  return (
    <form action={formAction} className={className}>
      {children}
      {showMessage ? (
        <p
          role="status"
          aria-live="polite"
          className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-[12px] leading-snug ${
            state.ok
              ? "border-moss-500/20 bg-moss-50 text-moss-700"
              : "border-clay-500/20 bg-clay-50 text-clay-600"
          } ${messageClassName}`}
        >
          {state.ok ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          ) : (
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          )}
          <span>{state.message}</span>
        </p>
      ) : null}
    </form>
  );
}
