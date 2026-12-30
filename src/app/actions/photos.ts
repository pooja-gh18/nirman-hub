"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { UPLOAD_IMAGE_LIMITS } from "@/lib/image-compress";
import { getBatchPhotosPage } from "@/lib/photos";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { BatchPhotoItem } from "@/types/nirman";

export interface PhotoActionResult {
  ok: boolean;
  error?: string;
}

export interface LoadMorePhotosResult {
  ok: boolean;
  photos: BatchPhotoItem[];
  hasMore: boolean;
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

  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, error: "Please sign in first." };
  }

  const expectedPrefix = `${input.batchId}/${profileRes.profile.id}/`;
  if (!input.storagePath.startsWith(expectedPrefix)) {
    return { ok: false, error: "Invalid photo path." };
  }

  const supabase = await createClient();
  const cleanupUploadedFile = async () => {
    await supabase.storage.from("batch-photos").remove([input.storagePath]);
  };

  if (input.fileSize <= 0 || input.fileSize > UPLOAD_IMAGE_LIMITS.batch.maxBytes) {
    await cleanupUploadedFile();
    return {
      ok: false,
      error: `Compressed image must be under ${UPLOAD_IMAGE_LIMITS.batch.label}.`,
    };
  }

  const uploaderName =
    profileRes.profile.role === "admin"
      ? `${profileRes.profile.name} (Admin)`
      : profileRes.profile.name;

  try {
    const { error } = await supabase.from("batch_photos").insert({
      batch_id: input.batchId,
      user_id: profileRes.profile.id,
      uploader_name: uploaderName,
      storage_path: input.storagePath,
      caption: input.caption.trim() || null,
      file_size: Math.round(input.fileSize),
    });

    if (error) {
      // Always clean up orphaned storage file if DB insert failed
      await cleanupUploadedFile();
      if (error.message?.includes("PHOTO_LIMIT_REACHED") || error.code === "23514") {
        return {
          ok: false,
          error: "PHOTO_LIMIT_REACHED",
        };
      }
      return {
        ok: false,
        error: "Could not save photo. Uploads open on your batch's Workshop .1 date.",
      };
    }
  } catch {
    await cleanupUploadedFile();
    return {
      ok: false,
      error: "Could not save photo. Please try again.",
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

export async function loadMoreBatchPhotosAction(input: {
  batchId: string;
  offset: number;
  isAdminMode?: boolean;
}): Promise<LoadMorePhotosResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, photos: [], hasMore: false, error: "Supabase is not configured." };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false, photos: [], hasMore: false, error: "Please sign in first." };
  }

  const isAdmin = profileRes.profile.role === "admin";
  if (!isAdmin && profileRes.profile.batchId !== input.batchId) {
    return { ok: false, photos: [], hasMore: false, error: "Not authorized for this batch." };
  }

  const page = await getBatchPhotosPage({
    batchId: input.batchId,
    currentUserId: profileRes.profile.id,
    isAdmin: Boolean(input.isAdminMode && isAdmin),
    offset: Math.max(0, Math.floor(input.offset)),
  });

  return { ok: true, photos: page.photos, hasMore: page.hasMore };
}
