import { cache } from "react";
import { io } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { DUMMY_BATCHES, DUMMY_PROFILE } from "@/lib/dummy-data";
import type { ApprovalStatus, Batch, LanguageCode, YouthProfile } from "@/types/nirman";

function makeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "NY";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export interface PublicBatchOption {
  id: string;
  name: string;
}

/**
 * Returns ONLY batch id and name for unauthenticated /signup visitors.
 * Calls the SECURITY DEFINER RPC `get_public_batches()`.
 */
export async function getPublicBatches(): Promise<PublicBatchOption[]> {
  if (!isSupabaseConfigured()) {
    return DUMMY_BATCHES.map((b) => ({ id: b.id, name: b.name }));
  }

  await io();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_batches");

  if (error || !data) {
    return [];
  }

  return (data as { id: string; name: string }[]).map((row) => ({
    id: row.id,
    name: row.name,
  }));
}

export async function getBatches(): Promise<Batch[]> {
  if (!isSupabaseConfigured()) {
    return DUMMY_BATCHES;
  }

  await io();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("batches")
    .select("id, name, workshop1_date, workshop2_date")
    .order("workshop1_date", { ascending: true });

  if (error || !data) {
    return [];
  }

  return data.map((row) => ({
    id: row.id,
    name: row.name,
    workshop1Date: row.workshop1_date,
    workshop2Date: row.workshop2_date,
  }));
}

export interface ProfileResult {
  configured: boolean;
  authenticated: boolean;
  setupCompleted: boolean;
  profile: YouthProfile;
  batch: Batch | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
}

/**
 * Per-request memoized via React `cache()` so multiple calls in a single render
 * never duplicate Supabase Auth / profile / signed-URL round trips.
 * Never caches across users or requests.
 */
export const getCurrentProfileResult = cache(async (): Promise<ProfileResult> => {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      setupCompleted: true,
      profile: DUMMY_PROFILE,
      batch: DUMMY_BATCHES[0] ?? null,
      avatarUrl: null,
      bannerUrl: null,
    };
  }

  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      configured: true,
      authenticated: false,
      setupCompleted: false,
      profile: DUMMY_PROFILE,
      batch: null,
      avatarUrl: null,
      bannerUrl: null,
    };
  }

  const { data: row } = await supabase
    .from("profiles")
    .select(
      "id, full_name, first_name, last_name, email, avatar_url, avatar_path, banner_path, phone, batch_id, language, role, setup_completed, approval_status, purpose, batches(id, name, workshop1_date, workshop2_date)"
    )
    .eq("id", user.id)
    .maybeSingle();

  const metaName =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    "Nirman Youth";
  const displayName = row?.full_name || metaName;
  const parts = displayName.trim().replace(/\s+/g, " ").split(" ").filter(Boolean);
  const firstName = row?.first_name?.trim() || parts[0] || "";
  const lastName =
    row?.last_name?.trim() || (parts.length > 1 ? parts.slice(1).join(" ") : "");

  let avatarUrl: string | null = row?.avatar_url ?? null;
  let bannerUrl: string | null = null;

  // Batch avatar + banner into a single Storage signed-URL request
  const pathsToSign: string[] = [];
  if (row?.avatar_path) pathsToSign.push(row.avatar_path);
  if (row?.banner_path) pathsToSign.push(row.banner_path);

  if (pathsToSign.length > 0) {
    const { data: signed } = await supabase.storage
      .from("profile-media")
      .createSignedUrls(pathsToSign, 3600);
    for (const item of signed ?? []) {
      if (!item.path || !item.signedUrl) continue;
      if (row?.avatar_path && item.path === row.avatar_path) {
        avatarUrl = item.signedUrl;
      }
      if (row?.banner_path && item.path === row.banner_path) {
        bannerUrl = item.signedUrl;
      }
    }
  }

  // Supabase returns joined many-to-one relation as object (or array depending on schema inference)
  const batchRel = row?.batches as
    | { id?: string; name?: string; workshop1_date?: string; workshop2_date?: string }
    | { id?: string; name?: string; workshop1_date?: string; workshop2_date?: string }[]
    | null
    | undefined;
  const rawBatch = Array.isArray(batchRel) ? batchRel[0] : batchRel;
  const batch: Batch | null =
    rawBatch?.id && rawBatch?.name && rawBatch?.workshop1_date && rawBatch?.workshop2_date
      ? {
          id: rawBatch.id,
          name: rawBatch.name,
          workshop1Date: rawBatch.workshop1_date,
          workshop2Date: rawBatch.workshop2_date,
        }
      : null;
  const batchName = batch?.name ?? rawBatch?.name ?? "No batch selected";

  return {
    configured: true,
    authenticated: true,
    setupCompleted: Boolean(row?.setup_completed),
    batch,
    avatarUrl,
    bannerUrl,
    profile: {
      id: user.id,
      name: displayName,
      firstName,
      lastName,
      subtitle: "Nirman Youth",
      email: row?.email ?? user.email ?? "",
      phone: row?.phone ?? "",
      batchId: row?.batch_id ?? "",
      batchName,
      language: (row?.language as LanguageCode | undefined) ?? "en",
      role: row?.role === "admin" ? "admin" : "youth",
      approvalStatus:
        row?.role === "admin"
          ? "approved"
          : ((row?.approval_status as ApprovalStatus | undefined) ?? "pending"),
      purpose: row?.purpose?.trim() || null,
      avatarInitials: makeInitials(displayName),
    },
  };
});
