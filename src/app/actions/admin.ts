"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { AdminYouthReflection, ResourceType } from "@/types/nirman";

export interface AdminActionResult {
  ok: boolean;
  error?: string;
  batchId?: string;
}

async function requireAdminClient() {
  if (!isSupabaseConfigured()) {
    return { ok: false as const, error: "Supabase is not configured." };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { ok: false as const, error: "Please sign in first." };
  }
  if (profileRes.profile.role !== "admin") {
    return { ok: false as const, error: "Admin access is required." };
  }
  const supabase = await createClient();
  return { ok: true as const, supabase };
}

function revalidateAdminPaths() {
  revalidatePath("/admin");
  revalidatePath("/setup");
  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/journey");
}

export async function createBatchAction(input: {
  name: string;
  workshop1Date: string;
  workshop2Date: string;
}): Promise<AdminActionResult> {
  const name = input.name.trim();
  const w1 = input.workshop1Date.trim();
  const w2 = input.workshop2Date.trim();

  if (!name) return { ok: false, error: "Batch name is required." };
  if (!w1 || !w2) return { ok: false, error: "Both workshop dates are required." };
  if (w2 <= w1) {
    return { ok: false, error: "Workshop 2.0 date must be after Workshop 1.0 date." };
  }

  const auth = await requireAdminClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { data, error } = await auth.supabase
    .from("batches")
    .insert({
      name,
      workshop1_date: w1,
      workshop2_date: w2,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "A batch with this name already exists." };
    }
    return { ok: false, error: "Could not create batch. Please check your permissions." };
  }

  revalidateAdminPaths();
  return { ok: true, batchId: data.id };
}

export async function updateBatchAction(input: {
  batchId: string;
  name: string;
  workshop1Date: string;
  workshop2Date: string;
}): Promise<AdminActionResult> {
  const name = input.name.trim();
  const w1 = input.workshop1Date.trim();
  const w2 = input.workshop2Date.trim();

  if (!input.batchId) return { ok: false, error: "Batch ID is required." };
  if (!name) return { ok: false, error: "Batch name is required." };
  if (!w1 || !w2) return { ok: false, error: "Both workshop dates are required." };
  if (w2 <= w1) {
    return { ok: false, error: "Workshop 2.0 date must be after Workshop 1.0 date." };
  }

  const auth = await requireAdminClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { error } = await auth.supabase
    .from("batches")
    .update({
      name,
      workshop1_date: w1,
      workshop2_date: w2,
    })
    .eq("id", input.batchId);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Another batch already uses this name." };
    }
    return { ok: false, error: "Could not update batch." };
  }

  revalidateAdminPaths();
  return { ok: true, batchId: input.batchId };
}

export async function addPreworkshopItemAction(input: {
  batchId: string;
  resourceId: string;
  dueDate: string | null;
}): Promise<AdminActionResult> {
  if (!input.batchId || !input.resourceId) {
    return { ok: false, error: "Batch and resource are required." };
  }

  const auth = await requireAdminClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  const cleanDue = input.dueDate?.trim() || null;

  const { data: existingRows } = await auth.supabase
    .from("preworkshop_items")
    .select("sort_order")
    .eq("batch_id", input.batchId)
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextSort = ((existingRows?.[0]?.sort_order as number | undefined) ?? 0) + 1;

  const { error } = await auth.supabase.from("preworkshop_items").upsert(
    {
      batch_id: input.batchId,
      resource_id: input.resourceId,
      due_date: cleanDue,
      sort_order: nextSort,
    },
    { onConflict: "batch_id,resource_id" }
  );

  if (error) {
    return { ok: false, error: "Could not add pre-workshop item." };
  }

  revalidateAdminPaths();
  return { ok: true };
}

export async function removePreworkshopItemAction(
  preworkshopItemId: string
): Promise<AdminActionResult> {
  if (!preworkshopItemId) {
    return { ok: false, error: "Item ID is required." };
  }

  const auth = await requireAdminClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  // Removing preworkshop_items sets reflections.preworkshop_item_id = NULL (ON DELETE SET NULL)
  // so youth reflections and points are never deleted.
  const { error } = await auth.supabase
    .from("preworkshop_items")
    .delete()
    .eq("id", preworkshopItemId);

  if (error) {
    return { ok: false, error: "Could not remove pre-workshop item." };
  }

  revalidateAdminPaths();
  return { ok: true };
}

export async function getYouthReflectionsForAdminAction(
  userId: string
): Promise<{
  ok: boolean;
  error?: string;
  reflections: AdminYouthReflection[];
}> {
  if (!userId) {
    return { ok: false, error: "Youth ID is required.", reflections: [] };
  }

  const auth = await requireAdminClient();
  if (!auth.ok) {
    return { ok: false, error: auth.error, reflections: [] };
  }

  const { data, error } = await auth.supabase.rpc("admin_get_youth_reflections", {
    p_user_id: userId,
  });

  if (error) {
    return {
      ok: false,
      error: "Could not load reflections right now.",
      reflections: [],
    };
  }

  const reflections: AdminYouthReflection[] = (
    (data ?? []) as {
      reflection_id: string;
      resource_title: string;
      resource_type: string;
      content: string;
      completed_at: string;
    }[]
  ).map((r) => ({
    reflectionId: r.reflection_id,
    resourceTitle: r.resource_title,
    resourceType: r.resource_type as ResourceType,
    content: r.content,
    completedAt: r.completed_at,
  }));

  return { ok: true, reflections };
}
