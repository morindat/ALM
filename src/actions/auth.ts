"use server";

import { signIn, signOut } from "@/lib/auth";
import { isAshokaEmail } from "@/lib/email";
import { actionError, isNextRedirect, type ActionState } from "@/actions/types";

export async function signInWithGoogleAction(): Promise<void> {
  await signIn("google", { redirectTo: "/catalogue" });
}

export async function signInDemoAction(
  _prevState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const email = String(formData.get("email") ?? formData.get("emailInput") ?? "")
    .trim()
    .toLowerCase();
  const next = String(formData.get("next") ?? "/catalogue");
  if (!email) return { ok: false, message: "Choose an account or type your Ashoka email." };
  if (!isAshokaEmail(email)) {
    return {
      ok: false,
      message: "Use your Ashoka address, e.g. firstname.lastname_ug2024@ashoka.edu.in.",
    };
  }

  try {
    await signIn("demo", { email, redirectTo: next.startsWith("/") ? next : "/catalogue" });
    return { ok: true };
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    if (error instanceof Error && error.name === "CredentialsSignin") {
      return { ok: false, message: "That Ashoka email could not be signed in." };
    }
    return actionError(error);
  }
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
}
