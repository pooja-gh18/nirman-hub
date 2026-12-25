"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { LanguageCode } from "@/types/nirman";

const ALLOWED_LANGUAGES: LanguageCode[] = ["en", "hi", "mr"];

export interface SettingsActionResult {
  ok: boolean;
  error?: string;
}

function revalidateProfilePaths() {
  revalidatePath("/");
  revalidatePath("/settings");
}

export async function updateProfileSettingsAction(input: {
  fullName: string;
  language: LanguageCode;
}): Promise<SettingsActionResult> {
  const fullName = input.fullName.trim();
  if (fullName.length < 2 || fullName.length > 80) {
    return { ok: false, error: "Please enter a name between 2 and 80 characters." };
  }
  if (!ALLOWED_LANGUAGES.includes(input.language)) {
    return { ok: false, error: "Please select English, Hindi, or Marathi." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, error: "Please sign in first." };
  }

  const supabase = await createClient();
  // Note: NEVER update role or batch_id here (also enforced by DB trigger).
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      language: input.language,
    })
    .eq("id", profileRes.profile.id);

  if (error) {
    return { ok: false, error: "Could not save settings. Please try again." };
  }

  revalidateProfilePaths();
  return { ok: true };
}

export async function setProfileMediaAction(input: {
  kind: "avatar" | "banner";
  storagePath: string | null;
}): Promise<SettingsActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, error: "Please sign in first." };
  }

  const userId = profileRes.profile.id;
  if (input.storagePath && !input.storagePath.startsWith(`${userId}/`)) {
    return { ok: false, error: "Invalid media path." };
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("profiles")
    .select("avatar_path, banner_path")
    .eq("id", userId)
    .maybeSingle();

  const oldPath =
    input.kind === "avatar" ? existing?.avatar_path : existing?.banner_path;

  const updatePayload =
    input.kind === "avatar"
      ? { avatar_path: input.storagePath, avatar_url: null }
      : { banner_path: input.storagePath };

  const { error } = await supabase
    .from("profiles")
    .update(updatePayload)
    .eq("id", userId);

  if (error) {
    if (input.storagePath) {
      await supabase.storage.from("profile-media").remove([input.storagePath]);
    }
    return { ok: false, error: "Could not update image." };
  }

  if (oldPath && oldPath !== input.storagePath) {
    await supabase.storage.from("profile-media").remove([oldPath]);
  }

  revalidateProfilePaths();
  return { ok: true };
}
