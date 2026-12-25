"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { MAX_UPLOAD_IMAGE_BYTES } from "@/lib/image-compress";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface PhotoActionResult {
  ok: boolean;
  error?: string;
}

function revalidatePhotoPaths() {
  revalidatePath("/photos");
  revalidatePath("/admin");
}

export async function saveBatchPhotoRecordAction(input: {
  batchId: string;
  storagePath: string;
  caption: string;
  fileSize: number;
}): Promise<PhotoActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  if (!input.batchId || !input.storagePath) {
    return { ok: false, error: "Missing batch or file path." };
  }
  if (input.fileSize <= 0 || input.fileSize > MAX_UPLOAD_IMAGE_BYTES) {
    return { ok: false, error: "Compressed image must be under 5 MB." };
  }

  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, error: "Please sign in first." };
  }

  const supabase = await createClient();
  const uploaderName =
    profileRes.profile.role === "admin"
      ? `${profileRes.profile.name} (Admin)`
      : profileRes.profile.name;

  const { error } = await supabase.from("batch_photos").insert({
    batch_id: input.batchId,
    user_id: profileRes.profile.id,
    uploader_name: uploaderName,
    storage_path: input.storagePath,
    caption: input.caption.trim() || null,
    file_size: Math.round(input.fileSize),
  });

  if (error) {
    // Clean up orphaned storage file if DB insert failed (e.g. before workshop1_date)
    await supabase.storage.from("batch-photos").remove([input.storagePath]);
    return {
      ok: false,
      error: "Could not save photo. Uploads open on your batch's Workshop 1.0 date.",
    };
  }

  revalidatePhotoPaths();
  return { ok: true };
}

export async function deleteBatchPhotoAction(
  photoId: string
): Promise<PhotoActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, error: "Please sign in first." };
  }

  const supabase = await createClient();
  const { data: photoRow } = await supabase
    .from("batch_photos")
    .select("id, user_id, storage_path")
    .eq("id", photoId)
    .maybeSingle();

  if (!photoRow) {
    return { ok: false, error: "Photo not found." };
  }

  const isAdmin = profileRes.profile.role === "admin";
  if (!isAdmin && photoRow.user_id !== profileRes.profile.id) {
    return { ok: false, error: "You can only delete your own photos." };
  }

  const { error: deleteErr } = await supabase
    .from("batch_photos")
    .delete()
    .eq("id", photoId);

  if (deleteErr) {
    return { ok: false, error: "Could not delete photo." };
  }

  await supabase.storage.from("batch-photos").remove([photoRow.storage_path]);

  revalidatePhotoPaths();
  return { ok: true };
}
