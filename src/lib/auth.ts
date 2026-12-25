import { io } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { DUMMY_BATCHES, DUMMY_PROFILE } from "@/lib/dummy-data";
import type { Batch, LanguageCode, YouthProfile } from "@/types/nirman";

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
  avatarUrl: string | null;
  bannerUrl: string | null;
}

export async function getCurrentProfileResult(): Promise<ProfileResult> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      setupCompleted: true,
      profile: DUMMY_PROFILE,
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
      avatarUrl: null,
      bannerUrl: null,
    };
  }

  const { data: row } = await supabase
    .from("profiles")
    .select(
      "id, full_name, email, avatar_url, avatar_path, banner_path, phone, batch_id, language, role, setup_completed, batches(name)"
    )
    .eq("id", user.id)
    .maybeSingle();

  const metaName =
    (user.user_metadata?.full_name as string | undefined) ??
    (user.user_metadata?.name as string | undefined) ??
    "Nirman Youth";
  const displayName = row?.full_name || metaName;

  let avatarUrl: string | null = row?.avatar_url ?? null;
  let bannerUrl: string | null = null;

  if (row?.avatar_path) {
    const { data: signedAvatar } = await supabase.storage
      .from("profile-media")
      .createSignedUrl(row.avatar_path, 3600);
    if (signedAvatar?.signedUrl) {
      avatarUrl = signedAvatar.signedUrl;
    }
  }

  if (row?.banner_path) {
    const { data: signedBanner } = await supabase.storage
      .from("profile-media")
      .createSignedUrl(row.banner_path, 3600);
    if (signedBanner?.signedUrl) {
      bannerUrl = signedBanner.signedUrl;
    }
  }

  // Supabase returns joined many-to-one relation as object (or array depending on schema inference)
  const batchRel = row?.batches as
    | { name?: string }
    | { name?: string }[]
    | null
    | undefined;
  const batchName = Array.isArray(batchRel)
    ? batchRel[0]?.name ?? "No batch selected"
    : batchRel?.name ?? "No batch selected";

  return {
    configured: true,
    authenticated: true,
    setupCompleted: Boolean(row?.setup_completed),
    avatarUrl,
    bannerUrl,
    profile: {
      id: user.id,
      name: displayName,
      subtitle: "Nirman Youth",
      email: row?.email ?? user.email ?? "",
      phone: row?.phone ?? "",
      batchId: row?.batch_id ?? "",
      batchName,
      language: (row?.language as LanguageCode | undefined) ?? "en",
      role: row?.role === "admin" ? "admin" : "youth",
      avatarInitials: makeInitials(displayName),
    },
  };
}
