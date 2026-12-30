"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getCurrentProfileResult } from "@/lib/auth";
import { DEVICE_LANG_COOKIE, getTranslations } from "@/lib/i18n";
import { UPLOAD_IMAGE_LIMITS } from "@/lib/image-compress";
import {
  PURPOSE_MAX_CHARS,
  PURPOSE_MAX_WORDS,
  countPurposeWords,
  normalizePurpose,
} from "@/lib/purpose";
import { normalizeNamePart } from "@/lib/signup-cookie";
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
  firstName: string;
  lastName: string;
  language: LanguageCode;
  purpose?: string | null;
}): Promise<SettingsActionResult> {
  const lang = ALLOWED_LANGUAGES.includes(input.language) ? input.language : "en";
  const t = getTranslations(lang);
  const firstName = normalizeNamePart(input.firstName ?? "");
  const lastName = normalizeNamePart(input.lastName ?? "");
  const purpose = normalizePurpose(input.purpose);

  if (purpose) {
    if (purpose.length > PURPOSE_MAX_CHARS) {
      return { ok: false, error: t.settings.errorPurposeTooLong };
    }
    if (countPurposeWords(purpose) > PURPOSE_MAX_WORDS) {
      return { ok: false, error: t.settings.errorPurposeTooManyWords };
    }
  }

  if (!firstName || !lastName) {
    return { ok: false, error: t.signup.errorMissingName };
  }
  const fullName = `${firstName} ${lastName}`;
  if (fullName.length < 3 || fullName.length > 80) {
    return { ok: false, error: "Please enter a name between 3 and 80 characters." };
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
      first_name: firstName,
      last_name: lastName,
      full_name: fullName,
      language: input.language,
      purpose,
    })
    .eq("id", profileRes.profile.id);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: t.signup.errorUsernameTaken };
    }
    return { ok: false, error: "Could not save settings. Please try again." };
  }

  const cookieStore = await cookies();
  cookieStore.set(DEVICE_LANG_COOKIE, input.language, {
    path: "/",
    maxAge: 31536000,
    sameSite: "lax",
  });

  revalidateProfilePaths();
  return { ok: true };
}

export async function updateLanguageOnlyAction(
  language: LanguageCode
): Promise<SettingsActionResult> {
  if (!ALLOWED_LANGUAGES.includes(language)) {
    return { ok: false, error: "Invalid language." };
  }

  const cookieStore = await cookies();
  cookieStore.set(DEVICE_LANG_COOKIE, language, {
    path: "/",
    maxAge: 31536000,
    sameSite: "lax",
  });

  if (!isSupabaseConfigured()) {
    return { ok: true };
  }

  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, error: "Please sign in first." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ language })
    .eq("id", profileRes.profile.id);

  if (error) {
    return { ok: false, error: "Could not save language." };
  }

  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/journey");
  revalidatePath("/photos");
  revalidatePath("/community");
  revalidatePath("/settings");
  revalidatePath("/settings/privacy");
  revalidatePath("/settings/help");
  return { ok: true };
}

export async function setProfileMediaAction(input: {
  kind: "avatar" | "banner";
  storagePath: string | null;
  fileSize?: number;
}): Promise<SettingsActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  if (input.storagePath && typeof input.fileSize === "number") {
    const limit = UPLOAD_IMAGE_LIMITS[input.kind];
    if (input.fileSize <= 0 || input.fileSize > limit.maxBytes) {
      return {
        ok: false,
        error: `Compressed ${input.kind === "avatar" ? "profile photo" : "banner"} must be under ${limit.label}.`,
      };
    }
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
