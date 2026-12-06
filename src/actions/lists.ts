"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import type { CollaboratorPermission, Visibility } from "@/lib/authz";
import {
  addListItem,
  createList,
  deleteList,
  inviteCollaborator,
  moveListItem,
  removeCollaborator,
  removeListItem,
  updateList,
  type ListKind,
} from "@/server/lists";
import {
  actionError,
  actionSuccess,
  readNumber,
  readString,
  type ActionState,
} from "@/actions/types";

function requireActorMessage() {
  return { ok: false, code: "AUTH_REQUIRED", message: "Sign in to manage reading lists." } as const;
}

export async function createListAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return requireActorMessage();

  let created: { id: number } | null = null;
  try {
    created = await createList(actor, {
      title: readString(formData, "title"),
      description: readString(formData, "description"),
      listKind: (readString(formData, "listKind") || "PERSONAL") as ListKind,
      visibility: (readString(formData, "visibility") || "PRIVATE") as Visibility,
      courseCode: readString(formData, "courseCode"),
      term: readString(formData, "term"),
    });
    revalidatePath("/lists");
    revalidatePath("/me");
  } catch (error) {
    return actionError(error);
  }

  redirect(`/lists/${created.id}/edit`);
}

export async function updateListAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return requireActorMessage();

  const listId = readNumber(formData, "listId");
  try {
    await updateList(actor, listId, {
      title: readString(formData, "title"),
      description: readString(formData, "description"),
      listKind: (readString(formData, "listKind") || "PERSONAL") as ListKind,
      visibility: (readString(formData, "visibility") || "PRIVATE") as Visibility,
      courseCode: readString(formData, "courseCode"),
      term: readString(formData, "term"),
    });
    revalidatePath(`/lists/${listId}`);
    revalidatePath(`/lists/${listId}/edit`);
    revalidatePath("/lists");
    return actionSuccess("List settings saved.");
  } catch (error) {
    return actionError(error);
  }
}

export async function addListItemAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return requireActorMessage();

  const listId = readNumber(formData, "listId");
  const bookId = readNumber(formData, "bookId");
  const note = readString(formData, "note");
  try {
    await addListItem(actor, listId, bookId, note);
    revalidatePath(`/lists/${listId}`);
    revalidatePath(`/lists/${listId}/edit`);
    return actionSuccess("Book added to the list.");
  } catch (error) {
    return actionError(error);
  }
}

export async function removeListItemAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return requireActorMessage();

  const listId = readNumber(formData, "listId");
  const itemId = readNumber(formData, "itemId");
  try {
    await removeListItem(actor, listId, itemId);
    revalidatePath(`/lists/${listId}`);
    revalidatePath(`/lists/${listId}/edit`);
    return actionSuccess("Removed from the list.");
  } catch (error) {
    return actionError(error);
  }
}

export async function moveListItemAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return requireActorMessage();

  const listId = readNumber(formData, "listId");
  const itemId = readNumber(formData, "itemId");
  const direction = readString(formData, "direction") === "up" ? "up" : "down";
  try {
    await moveListItem(actor, listId, itemId, direction);
    revalidatePath(`/lists/${listId}`);
    revalidatePath(`/lists/${listId}/edit`);
    return actionSuccess("Order updated.");
  } catch (error) {
    return actionError(error);
  }
}

export async function inviteCollaboratorAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return requireActorMessage();

  const listId = readNumber(formData, "listId");
  const email = readString(formData, "email");
  const permission = (readString(formData, "permission") || "VIEWER") as CollaboratorPermission;
  try {
    await inviteCollaborator(actor, listId, email, permission);
    revalidatePath(`/lists/${listId}`);
    revalidatePath(`/lists/${listId}/edit`);
    return actionSuccess("Collaborator added.");
  } catch (error) {
    return actionError(error);
  }
}

export async function removeCollaboratorAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return requireActorMessage();

  const listId = readNumber(formData, "listId");
  const userId = readNumber(formData, "userId");
  try {
    await removeCollaborator(actor, listId, userId);
    revalidatePath(`/lists/${listId}`);
    revalidatePath(`/lists/${listId}/edit`);
    return actionSuccess("Collaborator removed.");
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteListAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return requireActorMessage();

  const listId = readNumber(formData, "listId");
  try {
    await deleteList(actor, listId);
    revalidatePath("/lists");
    revalidatePath("/me");
  } catch (error) {
    return actionError(error);
  }

  redirect("/lists");
}
