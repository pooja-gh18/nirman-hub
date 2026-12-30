"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEVICE_LANG_COOKIE, getTranslations } from "@/lib/i18n";
import { normalizeNamePart, normalizePhone10 } from "@/lib/signup-cookie";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { LanguageCode } from "@/types/nirman";

const ALLOWED_LANGUAGES: LanguageCode[] = ["en", "hi", "mr"];

export interface SetupActionState {
  error: string | null;
}

export async function saveSetupAction(
  _prevState: SetupActionState,
  formData: FormData
): Promise<SetupActionState> {
  const firstName = normalizeNamePart(String(formData.get("firstName") ?? ""));
  const lastName = normalizeNamePart(String(formData.get("lastName") ?? ""));
  const phone = normalizePhone10(String(formData.get("phone") ?? ""));
  const batchId = String(formData.get("batchId") ?? "").trim();
  const language = String(formData.get("language") ?? "en") as LanguageCode;
  const t = getTranslations(ALLOWED_LANGUAGES.includes(language) ? language : "en");

  if (!firstName || !lastName) {
    return { error: t.signup.errorMissingName };
  }
  if (phone.length !== 10) {
    return { error: t.setup.errorInvalidPhone };
  }
  if (!batchId) {
    return { error: t.setup.errorMissingBatch };
  }
  if (!ALLOWED_LANGUAGES.includes(language)) {
    return { error: t.setup.errorInvalidLanguage };
  }

  const cookieStore = await cookies();
  cookieStore.set(DEVICE_LANG_COOKIE, language, {
    path: "/",
    maxAge: 31536000,
    sameSite: "lax",
  });

  // Stage 1 / pre-env fallback
  if (!isSupabaseConfigured()) {
    redirect("/");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const fullName = `${firstName} ${lastName}`;
  const avatarUrl =
    (user.user_metadata?.avatar_url as string | undefined) ??
    (user.user_metadata?.picture as string | undefined) ??
    null;

  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  const payload = {
    email: user.email ?? null,
    first_name: firstName,
    last_name: lastName,
    full_name: fullName,
    avatar_url: avatarUrl,
    phone,
    batch_id: batchId,
    language,
    setup_completed: true,
    approval_status: "pending",
    requested_at: new Date().toISOString(),
  };

  let error: { code?: string; message?: string; details?: string } | null = null;
  let savedCount = 0;

  if (existingProfile) {
    const { data: updatedRows, error: updateErr } = await supabase
      .from("profiles")
      .update(payload)
      .eq("id", user.id)
      .select("id");
    error = updateErr;
    savedCount = updatedRows?.length ?? 0;
  } else {
    const { data: insertedRows, error: insertErr } = await supabase
      .from("profiles")
      .insert({ id: user.id, ...payload })
      .select("id");
    error = insertErr;
    savedCount = insertedRows?.length ?? 0;
  }

  if (error || savedCount !== 1) {
    console.error("[saveSetupAction] Failed to save profile:", {
      userId: user.id,
      savedCount,
      error,
    });
    if (error?.code === "23505") {
      const msg = (error.message ?? "").toLowerCase();
      if (msg.includes("phone")) {
        return { error: t.signup.errorPhoneTaken };
      }
      return { error: t.signup.errorUsernameTaken };
    }
    return { error: t.setup.errorSaveFailed };
  }

  revalidatePath("/");
  revalidatePath("/settings");
  revalidatePath("/pending");
  redirect("/pending");
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
