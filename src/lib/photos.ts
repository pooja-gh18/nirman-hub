import { io } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { getTodayIST, toDateKeyIST } from "@/lib/dates";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { BatchPhotoItem, LanguageCode } from "@/types/nirman";

export const BATCH_PHOTOS_PAGE_SIZE = 12;

export interface YouthPhotosData {
  configured: boolean;
  authenticated: boolean;
  setupCompleted: boolean;
  isAdmin: boolean;
  language: LanguageCode;
  userId: string;
  uploaderName: string;
  batchId: string | null;
  batchName: string;
  workshop1Date: string | null;
  canUploadAndView: boolean;
  photos: BatchPhotoItem[];
  hasMore: boolean;
  myPhotoCount: number;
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

export async function getBatchPhotosPage(params: {
  batchId: string;
  currentUserId: string;
  isAdmin: boolean;
  offset?: number;
  limit?: number;
}): Promise<{ photos: BatchPhotoItem[]; hasMore: boolean }> {
  if (!isSupabaseConfigured() || !params.batchId) {
    return { photos: [], hasMore: false };
  }
  const offset = params.offset ?? 0;
  const limit = params.limit ?? BATCH_PHOTOS_PAGE_SIZE;

  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("batch_photos")
    .select("id, batch_id, user_id, uploader_name, storage_path, caption, file_size, created_at")
    .eq("batch_id", params.batchId)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit);

  const rawRows = rows ?? [];
  const hasMore = rawRows.length > limit;
  const pageRows = hasMore ? rawRows.slice(0, limit) : rawRows;
  const photos = await attachSignedUrls(pageRows, params.currentUserId, params.isAdmin);

  return { photos, hasMore };
}

export async function getYouthPhotosData(): Promise<YouthPhotosData> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      setupCompleted: true,
      isAdmin: false,
      language: "en",
      userId: "",
      uploaderName: "Nirman Youth",
      batchId: null,
      batchName: "Demo Batch",
      workshop1Date: null,
      canUploadAndView: false,
      photos: [],
      hasMore: false,
      myPhotoCount: 0,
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
      language: "en",
      userId: "",
      uploaderName: "",
      batchId: null,
      batchName: "",
      workshop1Date: null,
      canUploadAndView: false,
      photos: [],
      hasMore: false,
      myPhotoCount: 0,
    };
  }

  if (profileRes.profile.role === "admin") {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: true,
      isAdmin: true,
      language: profileRes.profile.language,
      userId: profileRes.profile.id,
      uploaderName: profileRes.profile.name,
      batchId: null,
      batchName: "",
      workshop1Date: null,
      canUploadAndView: false,
      photos: [],
      hasMore: false,
      myPhotoCount: 0,
    };
  }

  const batchId = profileRes.profile.batchId || null;
  if (!batchId) {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: profileRes.setupCompleted,
      isAdmin: false,
      language: profileRes.profile.language,
      userId: profileRes.profile.id,
      uploaderName: profileRes.profile.name,
      batchId: null,
      batchName: profileRes.profile.batchName,
      workshop1Date: null,
      canUploadAndView: false,
      photos: [],
      hasMore: false,
      myPhotoCount: 0,
    };
  }

  const todayIST = getTodayIST();
  const batch = profileRes.batch;
  const workshop1Date = batch?.workshop1Date ?? null;
  const canUploadAndView = Boolean(workshop1Date && todayIST >= workshop1Date);

  if (!canUploadAndView) {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: profileRes.setupCompleted,
      isAdmin: false,
      language: profileRes.profile.language,
      userId: profileRes.profile.id,
      uploaderName: profileRes.profile.name,
      batchId,
      batchName: batch?.name ?? profileRes.profile.batchName,
      workshop1Date,
      canUploadAndView: false,
      photos: [],
      hasMore: false,
      myPhotoCount: 0,
    };
  }

  const supabase = await createClient();
  const [{ photos, hasMore }, myCountRes] = await Promise.all([
    getBatchPhotosPage({
      batchId,
      currentUserId: profileRes.profile.id,
      isAdmin: false,
      offset: 0,
      limit: BATCH_PHOTOS_PAGE_SIZE,
    }),
    supabase
      .from("batch_photos")
      .select("id", { count: "exact", head: true })
      .eq("user_id", profileRes.profile.id),
  ]);

  return {
    configured: true,
    authenticated: true,
    setupCompleted: profileRes.setupCompleted,
    isAdmin: false,
    language: profileRes.profile.language,
    userId: profileRes.profile.id,
    uploaderName: profileRes.profile.name,
    batchId,
    batchName: batch?.name ?? profileRes.profile.batchName,
    workshop1Date,
    canUploadAndView: true,
    photos,
    hasMore,
    myPhotoCount: myCountRes.count ?? 0,
  };
}

export async function getAdminBatchPhotos(
  batchId: string,
  adminUserId: string
): Promise<BatchPhotoItem[]> {
  if (!isSupabaseConfigured() || !batchId) return [];
  const { photos } = await getBatchPhotosPage({
    batchId,
    currentUserId: adminUserId,
    isAdmin: true,
    offset: 0,
    limit: 50,
  });
  return photos;
}
