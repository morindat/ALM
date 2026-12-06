import { toUserFacingError } from "@/lib/errors";

export interface ActionState {
  ok: boolean | null;
  message?: string;
  code?: string;
  data?: unknown;
}

export const initialActionState: ActionState = { ok: null };

export function actionError(error: unknown): ActionState {
  const { message, code, details } = toUserFacingError(error);
  return { ok: false, message, code, data: details };
}

export function actionSuccess(message: string, data?: unknown): ActionState {
  return { ok: true, message, data };
}

export function readNumber(formData: FormData, key: string): number {
  const value = Number(formData.get(key));
  if (!Number.isFinite(value)) throw new Error(`Invalid number for ${key}`);
  return value;
}

export function readString(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export function isNextRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}
