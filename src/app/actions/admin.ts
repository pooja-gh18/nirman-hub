"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  AdminYouthReflection,
  ResourceContentType,
} from "@/types/nirman";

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
    return { ok: false, error: "Workshop .2 date must be after Workshop .1 date." };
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
    return { ok: false, error: "Workshop .2 date must be after Workshop .1 date." };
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
  // so youth reflections are never deleted.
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
      kind: string;
      resource_title: string;
      section_name?: string;
      content_type?: string;
      question: string | null;
      content: string;
      completed_at: string;
      replies?: { id: string; replyText: string; createdAt: string }[] | null;
    }[]
  ).map((r) => ({
    reflectionId: r.reflection_id,
    kind:
      r.kind === "meeting"
        ? "meeting"
        : r.kind === "custom"
        ? "custom"
        : "activity",
    resourceTitle: r.resource_title,
    resourceType: r.section_name ?? "Resource",
    sectionName: r.section_name ?? "Resource",
    contentType: (r.content_type as ResourceContentType | undefined) ?? "link",
    question: r.question ?? null,
    content: r.content,
    completedAt: r.completed_at,
    replies: Array.isArray(r.replies) ? r.replies : [],
  }));

  return { ok: true, reflections };
}

function normalizeMeetingLink(raw: string | null | undefined): {
  ok: true;
  value: string | null;
} | {
  ok: false;
  error: string;
} {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { ok: true, value: null };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") {
      return { ok: false, error: "Meeting link must start with https://" };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: "Please enter a valid https:// meeting link." };
  }
}

export async function saveMonthlyMeetingAction(input: {
  meetingId?: string | null;
  batchId: string;
  monthNumber: number;
  title: string;
  meetingDate: string | null;
  meetingTime: string | null;
  meetingLink: string | null;
  reflectionQuestionEn?: string | null;
  reflectionQuestionHi?: string | null;
  reflectionQuestionMr?: string | null;
}): Promise<AdminActionResult> {
  if (!input.batchId) {
    return { ok: false, error: "Batch is required." };
  }
  if (!Number.isInteger(input.monthNumber) || input.monthNumber < 1 || input.monthNumber > 12) {
    return { ok: false, error: "Month must be between 1 and 12." };
  }
  const cleanTitle = input.title.trim();
  if (!cleanTitle || cleanTitle.length > 120) {
    return { ok: false, error: "Title must be between 1 and 120 characters." };
  }

  const linkCheck = normalizeMeetingLink(input.meetingLink);
  if (!linkCheck.ok) {
    return { ok: false, error: linkCheck.error };
  }

  const cleanDate = input.meetingDate?.trim() || null;
  const rawTime = input.meetingTime?.trim() || null;
  const cleanTime = rawTime ? (rawTime.length === 5 ? `${rawTime}:00` : rawTime) : null;
  const cleanQEn = input.reflectionQuestionEn?.trim() || null;
  const cleanQHi = input.reflectionQuestionHi?.trim() || null;
  const cleanQMr = input.reflectionQuestionMr?.trim() || null;

  const auth = await requireAdminClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  if (input.meetingId) {
    // Check if schedule fields should be locked (DB trigger also enforces this)
    const { data: existing } = await auth.supabase
      .from("monthly_meetings")
      .select("id")
      .eq("id", input.meetingId)
      .maybeSingle();

    if (!existing) {
      return { ok: false, error: "Meeting not found." };
    }

    const [attCountRes, reflCountRes] = await Promise.all([
      auth.supabase
        .from("meeting_attendance")
        .select("id", { count: "exact", head: true })
        .eq("meeting_id", input.meetingId),
      auth.supabase
        .from("meeting_reflections")
        .select("id", { count: "exact", head: true })
        .eq("meeting_id", input.meetingId),
    ]);

    const isLocked =
      (attCountRes.count ?? 0) > 0 || (reflCountRes.count ?? 0) > 0;

    const updatePayload = isLocked
      ? {
          title: cleanTitle,
          meeting_link: linkCheck.value,
          reflection_question_en: cleanQEn,
          reflection_question_hi: cleanQHi,
          reflection_question_mr: cleanQMr,
          updated_at: new Date().toISOString(),
        }
      : {
          batch_id: input.batchId,
          month_number: input.monthNumber,
          title: cleanTitle,
          meeting_date: cleanDate,
          meeting_time: cleanTime,
          meeting_link: linkCheck.value,
          reflection_question_en: cleanQEn,
          reflection_question_hi: cleanQHi,
          reflection_question_mr: cleanQMr,
          updated_at: new Date().toISOString(),
        };

    const { error } = await auth.supabase
      .from("monthly_meetings")
      .update(updatePayload)
      .eq("id", input.meetingId);

    if (error) {
      if (error.message?.includes("MEETING_SCHEDULE_LOCKED")) {
        return {
          ok: false,
          error:
            "Batch, month, date, and time are locked after attendance or answers are recorded. Cancel this meeting and create a new one to reschedule.",
        };
      }
      return { ok: false, error: "Could not update monthly meeting." };
    }
  } else {
    const { error } = await auth.supabase.from("monthly_meetings").insert({
      batch_id: input.batchId,
      month_number: input.monthNumber,
      title: cleanTitle,
      meeting_date: cleanDate,
      meeting_time: cleanTime,
      meeting_link: linkCheck.value,
      reflection_question_en: cleanQEn,
      reflection_question_hi: cleanQHi,
      reflection_question_mr: cleanQMr,
      is_cancelled: false,
    });

    if (error) {
      return { ok: false, error: "Could not create monthly meeting." };
    }
  }

  revalidateAdminPaths();
  return { ok: true };
}

export async function cancelMonthlyMeetingAction(
  meetingId: string
): Promise<AdminActionResult> {
  if (!meetingId) return { ok: false, error: "Meeting ID is required." };

  const auth = await requireAdminClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { error } = await auth.supabase
    .from("monthly_meetings")
    .update({
      is_cancelled: true,
      cancelled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", meetingId);

  if (error) {
    return { ok: false, error: "Could not cancel meeting." };
  }

  revalidateAdminPaths();
  return { ok: true };
}

export async function deleteMonthlyMeetingAction(
  meetingId: string
): Promise<AdminActionResult> {
  if (!meetingId) return { ok: false, error: "Meeting ID is required." };

  const auth = await requireAdminClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { error } = await auth.supabase
    .from("monthly_meetings")
    .delete()
    .eq("id", meetingId);

  if (error) {
    if (error.message?.includes("MEETING_HAS_RECORDS")) {
      return {
        ok: false,
        error:
          "Cannot delete a meeting with attendance or reflection answers. Cancel it instead.",
      };
    }
    return { ok: false, error: "Could not delete meeting." };
  }

  revalidateAdminPaths();
  return { ok: true };
}

export async function setYouthApprovalAction(
  userId: string,
  status: "approved" | "rejected"
): Promise<AdminActionResult> {
  if (!userId) return { ok: false, error: "User ID is required." };
  if (status !== "approved" && status !== "rejected") {
    return { ok: false, error: "Invalid approval status." };
  }

  const auth = await requireAdminClient();
  if (!auth.ok) return { ok: false, error: auth.error };

  const { error } = await auth.supabase.rpc("admin_set_youth_approval", {
    p_user_id: userId,
    p_status: status,
  });

  if (error) {
    return {
      ok: false,
      error: "Could not update account approval status.",
    };
  }

  revalidateAdminPaths();
  revalidatePath("/admin/requests");
  revalidatePath("/pending");
  return { ok: true };
}
