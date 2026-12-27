"use server";

import { revalidatePath } from "next/cache";
import { getMonthNumberFromDates, getTodayIST } from "@/lib/dates";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

function revalidateAll() {
  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/journey");
}

export async function addPlanItemAction(input: {
  resourceId: string;
  plannedDate: string | null;
}): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("batch_id, batches(workshop1_date)")
    .eq("id", user.id)
    .maybeSingle();

  const batchRel = profile?.batches as
    | { workshop1_date?: string }
    | { workshop1_date?: string }[]
    | null
    | undefined;
  const workshop1Date = Array.isArray(batchRel)
    ? batchRel[0]?.workshop1_date ?? null
    : batchRel?.workshop1_date ?? null;

  const todayIST = getTodayIST();
  if (!workshop1Date || todayIST < workshop1Date) {
    return {
      ok: false,
      error: "The 12-month plan unlocks on your batch's Workshop .1 date.",
    };
  }

  const cleanDate = input.plannedDate?.trim() || null;
  const monthNumber = cleanDate
    ? getMonthNumberFromDates(cleanDate, workshop1Date)
    : getMonthNumberFromDates(todayIST, workshop1Date);

  const { error } = await supabase.from("plan_items").upsert(
    {
      user_id: user.id,
      resource_id: input.resourceId,
      planned_date: cleanDate,
      month_number: monthNumber,
    },
    { onConflict: "user_id,resource_id" }
  );

  if (error) {
    return { ok: false, error: "Could not add this item to your plan. Please try again." };
  }

  revalidateAll();
  return { ok: true };
}

export async function updatePlanDateAction(input: {
  planItemId: string;
  plannedDate: string | null;
}): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  const cleanDate = input.plannedDate?.trim() || null;

  // Preserve the item's assigned month_number (RLS validates cleanDate is inside that month or NULL)
  const { error } = await supabase
    .from("plan_items")
    .update({
      planned_date: cleanDate,
    })
    .eq("id", input.planItemId)
    .eq("user_id", user.id);

  if (error) {
    return {
      ok: false,
      error: "Could not update the date. Make sure it is inside this item's month (and not before Workshop .1).",
    };
  }

  revalidateAll();
  return { ok: true };
}

export async function removePlanItemAction(planItemId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  const { error } = await supabase
    .from("plan_items")
    .delete()
    .eq("id", planItemId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: "Could not remove this item." };
  }

  revalidateAll();
  return { ok: true };
}

export async function completeWithReflectionAction(input: {
  resourceId: string;
  planItemId?: string | null;
  preworkshopItemId?: string | null;
  content: string;
}): Promise<ActionResult> {
  const trimmed = input.content.trim();
  if (trimmed.length < 3) {
    return { ok: false, error: "Please write a short reflection before completing." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  const { error } = await supabase.from("reflections").upsert(
    {
      user_id: user.id,
      resource_id: input.resourceId,
      plan_item_id: input.planItemId ?? null,
      preworkshop_item_id: input.preworkshopItemId ?? null,
      content: trimmed,
      points: 10,
      completed_at: new Date().toISOString(),
    },
    { onConflict: "user_id,resource_id" }
  );

  if (error) {
    return { ok: false, error: "Could not save your reflection. Please try again." };
  }

  revalidateAll();
  return { ok: true };
}

export async function submitLetterAction(content: string): Promise<ActionResult> {
  const trimmed = content.trim();
  if (trimmed.length < 10) {
    return {
      ok: false,
      error: "Please write at least a short paragraph for your future self.",
    };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  // RLS strictly enforces: workshop1_date <= DB today (IST) < workshop2_date,
  // and UNIQUE(user_id) guarantees only one letter can ever be saved!
  const { error } = await supabase.from("letters").insert({
    user_id: user.id,
    content: trimmed,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        ok: false,
        error: "You have already sealed your Letter to Self. It unlocks at Workshop .2.",
      };
    }
    return {
      ok: false,
      error:
        "Your letter could not be saved right now. It can only be written between Workshop .1 and .2.",
    };
  }

  revalidateAll();
  return { ok: true };
}

export async function toggleMeetingAttendanceAction(input: {
  meetingId: string;
  attended: boolean;
}): Promise<ActionResult> {
  if (!input.meetingId) {
    return { ok: false, error: "Meeting ID is required." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  if (input.attended) {
    const { error } = await supabase.from("meeting_attendance").upsert(
      {
        meeting_id: input.meetingId,
        user_id: user.id,
      },
      { onConflict: "meeting_id,user_id" }
    );
    if (error) {
      return {
        ok: false,
        error: "You can mark attendance starting 30 minutes after the meeting start time (IST).",
      };
    }
  } else {
    const { error } = await supabase
      .from("meeting_attendance")
      .delete()
      .eq("meeting_id", input.meetingId)
      .eq("user_id", user.id);
    if (error) {
      return { ok: false, error: "Could not undo attendance." };
    }
  }

  revalidatePath("/journey");
  revalidatePath("/admin");
  return { ok: true };
}

export async function saveMeetingReflectionAction(input: {
  meetingId: string;
  questionSnapshot: string;
  content: string;
}): Promise<ActionResult> {
  const trimmed = input.content.trim();
  if (trimmed.length < 3) {
    return { ok: false, error: "Please write a short reflection before saving." };
  }
  const questionSnapshot = input.questionSnapshot.trim();
  if (!questionSnapshot) {
    return { ok: false, error: "No reflection question is set for this meeting." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  const { error } = await supabase.from("meeting_reflections").upsert(
    {
      meeting_id: input.meetingId,
      user_id: user.id,
      question_snapshot: questionSnapshot,
      content: trimmed,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "meeting_id,user_id" }
  );

  if (error) {
    return {
      ok: false,
      error: "Please mark this meeting attended before saving your reflection.",
    };
  }

  revalidatePath("/journey");
  revalidatePath("/reflections");
  revalidatePath("/admin");
  return { ok: true };
}

export async function saveMonthPlanBatchAction(input: {
  monthNumber: number;
  resourcePicks: { resourceId: string; plannedDate?: string | null }[];
  customActivities: {
    title: string;
    details?: string | null;
    plannedDate?: string | null;
    clientKey: string;
  }[];
}): Promise<ActionResult> {
  if (
    !Number.isInteger(input.monthNumber) ||
    input.monthNumber < 1 ||
    input.monthNumber > 12
  ) {
    return { ok: false, error: "Invalid month selected." };
  }

  if (
    input.resourcePicks.length === 0 &&
    input.customActivities.length === 0
  ) {
    return { ok: false, error: "Pick at least one resource or add an activity." };
  }

  for (const r of input.resourcePicks) {
    if (!r.resourceId) {
      return { ok: false, error: "Invalid resource selected." };
    }
  }

  for (const c of input.customActivities) {
    if (!c.title.trim()) {
      return { ok: false, error: "Each activity needs a title." };
    }
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  const { error } = await supabase.rpc("save_month_plan_batch", {
    p_month_number: input.monthNumber,
    p_resource_picks: input.resourcePicks.map((r) => ({
      resourceId: r.resourceId,
      plannedDate: r.plannedDate?.trim() || null,
    })),
    p_custom_activities: input.customActivities.map((c) => ({
      title: c.title.trim(),
      details: c.details?.trim() || null,
      plannedDate: c.plannedDate?.trim() || null,
      clientKey: c.clientKey,
    })),
  });

  if (error) {
    if (error.message?.includes("DATE_OUT_OF_MONTH")) {
      return {
        ok: false,
        error: `Please pick dates inside Month ${input.monthNumber} (not before Workshop .1 for Month 1).`,
      };
    }
    if (error.message?.includes("INVALID_TITLE")) {
      return { ok: false, error: "Each activity needs a title (1–160 characters)." };
    }
    return {
      ok: false,
      error: "Could not save your Month plan. Nothing was saved — please try again.",
    };
  }

  revalidateAll();
  return { ok: true };
}

export async function updateCustomActivityAction(input: {
  id: string;
  title: string;
  details?: string | null;
  plannedDate: string | null;
}): Promise<ActionResult> {
  const title = input.title.trim();
  if (!title || title.length > 160) {
    return { ok: false, error: "Activity title must be between 1 and 160 characters." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  const cleanDate = input.plannedDate?.trim() || null;

  const { error } = await supabase
    .from("custom_plan_activities")
    .update({
      title,
      details: input.details?.trim() || null,
      planned_date: cleanDate,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id)
    .eq("user_id", user.id);

  if (error) {
    return {
      ok: false,
      error: "Could not update this activity. Make sure the date is inside the same month and it is not completed.",
    };
  }

  revalidateAll();
  return { ok: true };
}

export async function deleteCustomActivityAction(id: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  const { error } = await supabase
    .from("custom_plan_activities")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: "Could not delete this activity." };
  }

  revalidateAll();
  return { ok: true };
}

export async function completeCustomActivityAction(input: {
  id: string;
  content: string;
}): Promise<ActionResult> {
  const trimmed = input.content.trim();
  if (trimmed.length < 3) {
    return { ok: false, error: "Please write a short reflection before completing." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured yet." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in first." };

  const { error } = await supabase
    .from("custom_plan_activities")
    .update({
      reflection_content: trimmed,
      completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id)
    .eq("user_id", user.id);

  if (error) {
    return {
      ok: false,
      error: "Could not save your reflection. Please try again.",
    };
  }

  revalidateAll();
  revalidatePath("/reflections");
  revalidatePath("/admin");
  return { ok: true };
}
