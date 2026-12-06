"use server";

import { revalidatePath } from "next/cache";
import { getActor } from "@/lib/auth";
import { rateBook, toggleWishlist } from "@/server/profile";
import { actionError, actionSuccess, readNumber, type ActionState } from "@/actions/types";

export async function toggleWishlistAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) {
    return { ok: false, code: "AUTH_REQUIRED", message: "Sign in to save books to your wishlist." };
  }

  const bookId = readNumber(formData, "bookId");
  try {
    const result = await toggleWishlist(actor, bookId);
    revalidatePath(`/books/${bookId}`);
    revalidatePath("/me");
    return actionSuccess(
      result.wishlisted ? "Added to your wishlist." : "Removed from your wishlist.",
      result,
    );
  } catch (error) {
    return actionError(error);
  }
}

export async function rateBookAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in to rate books." };

  const bookId = readNumber(formData, "bookId");
  const rating = readNumber(formData, "rating");
  try {
    await rateBook(actor, bookId, rating);
    revalidatePath(`/books/${bookId}`);
    revalidatePath("/me");
    return actionSuccess("Rating saved.");
  } catch (error) {
    return actionError(error);
  }
}
