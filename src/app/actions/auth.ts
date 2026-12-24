"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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
  const rawPhone = String(formData.get("phone") ?? "").trim();
  const batchId = String(formData.get("batchId") ?? "").trim();
  const language = String(formData.get("language") ?? "en") as LanguageCode;

  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length < 10) {
    return { error: "Please enter a valid 10-digit phone number." };
  }
  if (!batchId) {
    return { error: "Please choose your NIRMAN batch." };
  }
  if (!ALLOWED_LANGUAGES.includes(language)) {
    return { error: "Please choose a supported language." };
  }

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

  // Note: NEVER update `role` from user input (also protected by RLS + trigger).
  const fullName =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    null;
  const avatarUrl =
    (user.user_metadata?.avatar_url as string | undefined) ??
    (user.user_metadata?.picture as string | undefined) ??
    null;

  const { error } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        email: user.email ?? null,
        full_name: fullName,
        avatar_url: avatarUrl,
        phone: rawPhone,
        batch_id: batchId,
        language,
        setup_completed: true,
      },
      { onConflict: "id" }
    );

  if (error) {
    return { error: "Could not save your profile right now. Please try again." };
  }

  revalidatePath("/");
  revalidatePath("/settings");
  redirect("/");
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
