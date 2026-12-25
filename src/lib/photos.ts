import { io } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { getTodayIST, toDateKeyIST } from "@/lib/dates";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { BatchPhotoItem } from "@/types/nirman";

export interface YouthPhotosData {
  configured: boolean;
  authenticated: boolean;
  setupCompleted: boolean;
  isAdmin: boolean;
  userId: string;
  uploaderName: string;
  batchId: string | null;
  batchName: string;
  workshop1Date: string | null;
  canUploadAndView: boolean;
  photos: BatchPhotoItem[];
}

async function attachSignedUrls(
  rows: {
    id: string;
    batch_id: string;
    user_id: string;
    uploader_name: string;
    storage_path: string;
    caption: string | null;
    file_size: number;
    created_at: string;
  }[],
  currentUserId: string,
  isAdmin: boolean
): Promise<BatchPhotoItem[]> {
  if (rows.length === 0) return [];
  const supabase = await createClient();
  const paths = rows.map((r) => r.storage_path);
  const { data: signed } = await supabase.storage
    .from("batch-photos")
    .createSignedUrls(paths, 3600);

  const urlMap = new Map<string, string>();
  for (const item of signed ?? []) {
    if (item.path && item.signedUrl) {
      urlMap.set(item.path, item.signedUrl);
    }
  }

  return rows
    .map((r) => {
      const signedUrl = urlMap.get(r.storage_path) ?? "";
      if (!signedUrl) return null;
      return {
        id: r.id,
        batchId: r.batch_id,
        userId: r.user_id,
        uploaderName: r.uploader_name,
        storagePath: r.storage_path,
        signedUrl,
        caption: r.caption,
        fileSize: r.file_size,
        createdAt: toDateKeyIST(r.created_at),
        canDelete: isAdmin || r.user_id === currentUserId,
      };
    })
    .filter((x): x is BatchPhotoItem => x !== null);
}

export async function getYouthPhotosData(): Promise<YouthPhotosData> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      setupCompleted: true,
      isAdmin: false,
      userId: "",
      uploaderName: "Nirman Youth",
      batchId: null,
      batchName: "Demo Batch",
      workshop1Date: null,
      canUploadAndView: false,
      photos: [],
    };
  }

  await io();
  const profileRes = await getCurrentProfileResult();

  if (!profileRes.authenticated) {
    return {
      configured: true,
      authenticated: false,
      setupCompleted: false,
      isAdmin: false,
      userId: "",
      uploaderName: "",
      batchId: null,
      batchName: "",
      workshop1Date: null,
      canUploadAndView: false,
      photos: [],
    };
  }

  if (profileRes.profile.role === "admin") {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: true,
      isAdmin: true,
      userId: profileRes.profile.id,
      uploaderName: profileRes.profile.name,
      batchId: null,
      batchName: "",
      workshop1Date: null,
      canUploadAndView: false,
      photos: [],
    };
  }

  const batchId = profileRes.profile.batchId || null;
  if (!batchId) {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: profileRes.setupCompleted,
      isAdmin: false,
      userId: profileRes.profile.id,
      uploaderName: profileRes.profile.name,
      batchId: null,
      batchName: profileRes.profile.batchName,
      workshop1Date: null,
      canUploadAndView: false,
      photos: [],
    };
  }

  const supabase = await createClient();
  const { data: batch } = await supabase
    .from("batches")
    .select("id, name, workshop1_date")
    .eq("id", batchId)
    .maybeSingle();

  const todayIST = getTodayIST();
  const workshop1Date = batch?.workshop1_date ?? null;
  const canUploadAndView = Boolean(workshop1Date && todayIST >= workshop1Date);

  if (!canUploadAndView) {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: profileRes.setupCompleted,
      isAdmin: false,
      userId: profileRes.profile.id,
      uploaderName: profileRes.profile.name,
      batchId,
      batchName: batch?.name ?? profileRes.profile.batchName,
      workshop1Date,
      canUploadAndView: false,
      photos: [],
    };
  }

  const { data: rows } = await supabase
    .from("batch_photos")
    .select("id, batch_id, user_id, uploader_name, storage_path, caption, file_size, created_at")
    .eq("batch_id", batchId)
    .order("created_at", { ascending: false });

  const photos = await attachSignedUrls(
    rows ?? [],
    profileRes.profile.id,
    false
  );

  return {
    configured: true,
    authenticated: true,
    setupCompleted: profileRes.setupCompleted,
    isAdmin: false,
    userId: profileRes.profile.id,
    uploaderName: profileRes.profile.name,
    batchId,
    batchName: batch?.name ?? profileRes.profile.batchName,
    workshop1Date,
    canUploadAndView: true,
    photos,
  };
}

export async function getAdminBatchPhotos(
  batchId: string,
  adminUserId: string
): Promise<BatchPhotoItem[]> {
  if (!isSupabaseConfigured() || !batchId) return [];
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("batch_photos")
    .select("id, batch_id, user_id, uploader_name, storage_path, caption, file_size, created_at")
    .eq("batch_id", batchId)
    .order("created_at", { ascending: false });

  return attachSignedUrls(rows ?? [], adminUserId, true);
}
