"use server";

import { revalidatePath } from "next/cache";
import { getActor } from "@/lib/auth";
import { formatDate, ordinal } from "@/lib/format";
import { borrowNow, cancelHold, placeHold } from "@/server/holds";
import { actionError, actionSuccess, readNumber, type ActionState } from "@/actions/types";

export async function placeHoldAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) {
    return {
      ok: false,
      code: "AUTH_REQUIRED",
      message: "Sign in to place a hold on this title.",
    };
  }

  const bookId = readNumber(formData, "bookId");
  try {
    const result = await placeHold(actor, bookId);
    revalidatePath(`/books/${bookId}`);
    revalidatePath("/catalogue");
    revalidatePath("/me");
    revalidatePath("/librarian");
    return actionSuccess(
      `You joined the queue at position ${ordinal(result.position)} of ${result.queueLength}. We will email you when a copy is ready.`,
      result,
    );
  } catch (error) {
    return actionError(error);
  }
}

export async function borrowNowAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) {
    return {
      ok: false,
      code: "AUTH_REQUIRED",
      message: "Sign in to reserve this book.",
    };
  }

  const bookId = readNumber(formData, "bookId");
  try {
    const result = await borrowNow(actor, bookId);
    revalidatePath(`/books/${bookId}`);
    revalidatePath("/catalogue");
    revalidatePath("/me");
    revalidatePath("/librarian");
    return actionSuccess(
      `Copy reserved. Show barcode ${result.barcode} at the circulation desk by ${formatDate(result.expiresAt)} to collect it.`,
      result,
    );
  } catch (error) {
    return actionError(error);
  }
}

export async function cancelHoldAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Please sign in first." };

  const holdId = readNumber(formData, "holdId");
  const bookId = formData.get("bookId") ? readNumber(formData, "bookId") : null;

  try {
    const result = await cancelHold(actor, holdId);
    if (bookId) revalidatePath(`/books/${bookId}`);
    revalidatePath("/me");
    revalidatePath("/librarian");
    return actionSuccess(
      result.cancelled
        ? result.promoted
          ? `Hold cancelled. The copy has been offered to the next reader in the queue.`
          : "Hold cancelled."
        : "That hold was already closed.",
      result,
    );
  } catch (error) {
    return actionError(error);
  }
}
