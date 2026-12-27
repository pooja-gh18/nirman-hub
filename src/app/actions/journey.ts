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

  const { data: profile } = await supabase
    .from("profiles")
    .select("batches(workshop1_date)")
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

  const cleanDate = input.plannedDate?.trim() || null;
  const monthNumber = cleanDate
    ? getMonthNumberFromDates(cleanDate, workshop1Date)
    : 1;

  const { error } = await supabase
    .from("plan_items")
    .update({
      planned_date: cleanDate,
      month_number: monthNumber,
    })
    .eq("id", input.planItemId)
    .eq("user_id", user.id);

  if (error) {
    return { ok: false, error: "Could not update the date. Please try again." };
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
