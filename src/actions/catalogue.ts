"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import {
  archiveBook,
  createBook,
  mergeWorks,
  updateBook,
  withdrawCopy,
} from "@/server/librarian";
import {
  actionError,
  actionSuccess,
  readNumber,
  readString,
  type ActionState,
} from "@/actions/types";

function librarianRequired() {
  return {
    ok: false,
    code: "FORBIDDEN",
    message: "Only librarians can edit the catalogue.",
  } as const;
}

export async function createBookAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in as a librarian." };
  if (actor.role !== "LIBRARIAN") return librarianRequired();

  let created: { bookId: number; barcodes: string[] } | null = null;
  try {
    const yearValue = readString(formData, "year");
    const pagesValue = readString(formData, "pages");
    created = await createBook(actor, {
      title: readString(formData, "title"),
      subtitle: readString(formData, "subtitle"),
      authors: readString(formData, "authors"),
      subjects: readString(formData, "subjects"),
      year: yearValue ? Number(yearValue) : null,
      language: readString(formData, "language") || "en",
      publisher: readString(formData, "publisher"),
      isbn13: readString(formData, "isbn13"),
      pages: pagesValue ? Number(pagesValue) : null,
      copies: Number(readString(formData, "copies") || "1"),
      callNo: readString(formData, "callNo"),
      location: readString(formData, "location"),
    });
    revalidatePath("/librarian/catalogue");
    revalidatePath("/catalogue");
    revalidatePath("/");
  } catch (error) {
    return actionError(error);
  }

  redirect(`/librarian/catalogue?created=${created.bookId}`);
}

export async function withdrawCopyAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in as a librarian." };
  if (actor.role !== "LIBRARIAN") return librarianRequired();

  try {
    await withdrawCopy(actor, readString(formData, "barcode"));
    revalidatePath("/librarian/catalogue");
    revalidatePath("/catalogue");
    return actionSuccess("Copy withdrawn from circulation.");
  } catch (error) {
    return actionError(error);
  }
}

export async function archiveBookAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in as a librarian." };
  if (actor.role !== "LIBRARIAN") return librarianRequired();

  try {
    await archiveBook(actor, readNumber(formData, "bookId"));
    revalidatePath("/librarian/catalogue");
    revalidatePath("/catalogue");
    revalidatePath("/");
    return actionSuccess("Work archived. Its history is preserved.");
  } catch (error) {
    return actionError(error);
  }
}

export async function updateBookAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in as a librarian." };
  if (actor.role !== "LIBRARIAN") return librarianRequired();

  const bookId = readNumber(formData, "bookId");
  try {
    const yearValue = readString(formData, "year");
    await updateBook(actor, bookId, {
      title: readString(formData, "title"),
      subtitle: readString(formData, "subtitle"),
      description: readString(formData, "description"),
      authors: readString(formData, "authors"),
      subjects: readString(formData, "subjects"),
      year: yearValue ? Number(yearValue) : null,
      language: readString(formData, "language") || "en",
    });
    revalidatePath("/librarian/catalogue");
    revalidatePath("/catalogue");
    revalidatePath(`/books/${bookId}`);
  } catch (error) {
    return actionError(error);
  }

  redirect(`/librarian/catalogue?book=${bookId}&updated=1`);
}

export async function mergeWorksAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in as a librarian." };
  if (actor.role !== "LIBRARIAN") return librarianRequired();

  try {
    const result = await mergeWorks(
      actor,
      readNumber(formData, "primaryId"),
      readNumber(formData, "duplicateId"),
    );
    revalidatePath("/librarian/catalogue");
    revalidatePath("/catalogue");
    revalidatePath("/lists");
    return actionSuccess(
      `Merged “${result.duplicateTitle}” into “${result.primaryTitle}”. The duplicate is archived and its editions now belong to the primary work.`,
      result,
    );
  } catch (error) {
    return actionError(error);
  }
}
