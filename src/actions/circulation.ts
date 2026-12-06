"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import { formatDate, formatPaise } from "@/lib/format";
import {
  issueLoan,
  renewLoan,
  returnLoan,
  runOverdueSweep,
  settleFines,
} from "@/server/circulation";
import { runExpirySweep } from "@/server/holds";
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
    message: "Only librarians can use the circulation console.",
  } as const;
}

export async function issueLoanAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in as a librarian." };
  if (actor.role !== "LIBRARIAN") return librarianRequired();

  try {
    const receipt = await issueLoan(
      actor,
      readString(formData, "memberEmail"),
      readString(formData, "barcode"),
    );
    revalidatePath("/librarian");
    revalidatePath("/me");
    return actionSuccess(
      `Issued “${receipt.bookTitle}” to ${receipt.memberName}. Due ${formatDate(receipt.dueAt)}.`,
      receipt,
    );
  } catch (error) {
    return actionError(error);
  }
}

export async function returnLoanAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in as a librarian." };
  if (actor.role !== "LIBRARIAN") return librarianRequired();

  try {
    const receipt = await returnLoan(actor, readString(formData, "barcode"));
    revalidatePath("/librarian");
    revalidatePath("/me");

    if (receipt.idempotent) {
      return actionSuccess(
        `That copy was already returned${
          receipt.returnedAt ? ` on ${formatDate(receipt.returnedAt)}` : ""
        }.`,
        receipt,
      );
    }

    const fineText = receipt.finePaise > 0 ? ` A fine of ${formatPaise(receipt.finePaise)} was recorded.` : "";
    const promotionText = receipt.promoted
      ? ` The copy is reserved for ${receipt.promoted.memberName} until ${formatDate(receipt.promoted.expiresAt)}.`
      : "";
    return actionSuccess(
      `“${receipt.bookTitle}” returned.${fineText}${promotionText}`,
      receipt,
    );
  } catch (error) {
    return actionError(error);
  }
}

export async function renewLoanAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Please sign in first." };

  let result: { dueAt: string; renewals: number };
  try {
    result = await renewLoan(actor, readNumber(formData, "loanId"));
    revalidatePath("/me");
    revalidatePath("/librarian");
  } catch (error) {
    return actionError(error);
  }

  const returnTo = readString(formData, "returnTo");
  if (returnTo.startsWith("/librarian")) {
    const memberEmail = readString(formData, "memberEmail");
    redirect(`${returnTo}?member=${encodeURIComponent(memberEmail)}&renewed=1`);
  }

  return actionSuccess(`Loan renewed until ${formatDate(result.dueAt)}.`, result);
}

export async function runExpirySweepAction(
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in as a librarian." };
  if (actor.role !== "LIBRARIAN") return librarianRequired();

  try {
    const result = await runExpirySweep(actor);
    revalidatePath("/librarian");
    revalidatePath("/catalogue");
    return actionSuccess(
      result.expired === 0
        ? "No ready holds have expired."
        : `${result.expired} expired hold${result.expired === 1 ? "" : "s"} released; ${result.promoted} next reader${result.promoted === 1 ? "" : "s"} promoted.`,
      result,
    );
  } catch (error) {
    return actionError(error);
  }
}

export async function runOverdueSweepAction(
  _prevState: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in as a librarian." };
  if (actor.role !== "LIBRARIAN") return librarianRequired();

  try {
    const result = await runOverdueSweep(actor);
    revalidatePath("/librarian");
    return actionSuccess(
      `${result.overdue} overdue loan${result.overdue === 1 ? "" : "s"} found; ${result.noticesCreated} new notice${result.noticesCreated === 1 ? "" : "s"} queued.`,
      result,
    );
  } catch (error) {
    return actionError(error);
  }
}

export async function settleFinesAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await getActor();
  if (!actor) return { ok: false, code: "AUTH_REQUIRED", message: "Sign in as a librarian." };
  if (actor.role !== "LIBRARIAN") return librarianRequired();

  let result: { count: number; totalPaise: number };
  try {
    const memberId = readNumber(formData, "memberId");
    result = await settleFines(actor, memberId);
    revalidatePath("/librarian");
    revalidatePath("/me");
  } catch (error) {
    return actionError(error);
  }

  const returnTo = readString(formData, "returnTo");
  if (returnTo.startsWith("/librarian")) {
    const memberEmail = readString(formData, "memberEmail");
    redirect(`${returnTo}?member=${encodeURIComponent(memberEmail)}&finePaid=${result.count}`);
  }

  return actionSuccess(
    result.count === 0
      ? "There are no unpaid fines for this member."
      : `Recorded payment for ${result.count} fine${result.count === 1 ? "" : "s"} totalling ${formatPaise(result.totalPaise)}.`,
    result,
  );
}
