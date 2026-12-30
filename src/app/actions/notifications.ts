"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { toDateKeyIST } from "@/lib/dates";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  NotificationItem,
  NotificationType,
  ReflectionReply,
  ReflectionWithRepliesPreview,
} from "@/types/nirman";

export async function getNotificationsSummaryAction(limit = 30): Promise<{
  ok: boolean;
  items: NotificationItem[];
  unreadCount: number;
}> {
  if (!isSupabaseConfigured()) {
    return { ok: true, items: [], unreadCount: 0 };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated || profileRes.profile.role !== "youth") {
    return { ok: false, items: [], unreadCount: 0 };
  }

  const supabase = await createClient();
  const userId = profileRes.profile.id;

  const [listRes, countRes] = await Promise.all([
    supabase
      .from("notifications")
      .select(
        "id, type, title, body, resource_count, reflection_kind, reflection_id, reply_id, meeting_id, meeting_date, meeting_time, meeting_link, read_at, created_at"
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("read_at", null),
  ]);

  if (listRes.error) {
    console.error("[notifications] refresh failed:", listRes.error);
    return { ok: false, items: [], unreadCount: 0 };
  }

  const items: NotificationItem[] = (listRes.data ?? []).map((row) => ({
    id: row.id,
    type: row.type as NotificationType,
    title: row.title,
    body: row.body ?? null,
    resourceCount: row.resource_count ?? 1,
    reflectionKind:
      row.reflection_kind === "meeting"
        ? "meeting"
        : row.reflection_kind === "custom"
        ? "custom"
        : row.reflection_kind === "activity"
        ? "activity"
        : null,
    reflectionId: row.reflection_id ?? null,
    replyId: row.reply_id ?? null,
    meetingId: row.meeting_id ?? null,
    meetingDate: row.meeting_date ?? null,
    meetingTime: row.meeting_time ? row.meeting_time.slice(0, 5) : null,
    meetingLink: row.meeting_link ?? null,
    readAt: row.read_at ?? null,
    createdAt: row.created_at,
  }));

  return {
    ok: true,
    items,
    unreadCount: countRes.count ?? items.filter((n) => !n.readAt).length,
  };
}

export async function markAllNotificationsReadAction(): Promise<{
  ok: boolean;
}> {
  if (!isSupabaseConfigured()) return { ok: true };
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated || profileRes.profile.role !== "youth") {
    return { ok: false };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", profileRes.profile.id)
    .is("read_at", null);

  if (error) {
    console.error("[notifications] mark read failed:", error);
    return { ok: false };
  }

  revalidatePath("/");
  return { ok: true };
}

export async function getReflectionPreviewForNotificationAction(
  kind: "activity" | "meeting" | "custom",
  reflectionId: string
): Promise<{
  ok: boolean;
  preview: ReflectionWithRepliesPreview | null;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { ok: false, preview: null, error: "Supabase is not configured." };
  }
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated || profileRes.profile.role !== "youth") {
    return { ok: false, preview: null, error: "Please sign in." };
  }

  const supabase = await createClient();
  const userId = profileRes.profile.id;

  const repliesRes = await supabase
    .from("reflection_replies")
    .select("id, reply_text, created_at")
    .eq("youth_id", userId)
    .eq("reflection_kind", kind)
    .eq("reflection_id", reflectionId)
    .order("created_at", { ascending: true });

  const replies: ReflectionReply[] = (repliesRes.data ?? []).map((r) => ({
    id: r.id,
    replyText: r.reply_text,
    createdAt: r.created_at,
  }));

  if (kind === "activity") {
    const { data } = await supabase
      .from("reflections")
      .select("id, content, question_snapshot, completed_at, resources(title)")
      .eq("id", reflectionId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!data) {
      return { ok: false, preview: null, error: "Reflection not found." };
    }
    const resObj = Array.isArray(data.resources)
      ? data.resources[0]
      : data.resources;
    const title =
      (resObj as { title?: string } | null)?.title ?? "Activity Reflection";

    return {
      ok: true,
      preview: {
        kind,
        reflectionId: data.id,
        title,
        question: data.question_snapshot ?? null,
        content: data.content,
        dateKey: toDateKeyIST(data.completed_at),
        replies,
      },
    };
  }

  if (kind === "meeting") {
    const { data } = await supabase
      .from("meeting_reflections")
      .select("id, question_snapshot, content, updated_at, monthly_meetings(month_number)")
      .eq("id", reflectionId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!data) {
      return { ok: false, preview: null, error: "Reflection not found." };
    }
    const mtgObj = Array.isArray(data.monthly_meetings)
      ? data.monthly_meetings[0]
      : data.monthly_meetings;
    const monthNumber = (mtgObj as { month_number?: number } | null)?.month_number;

    return {
      ok: true,
      preview: {
        kind,
        reflectionId: data.id,
        title: monthNumber ? `Month ${monthNumber} Meeting` : "Monthly Meeting",
        question: data.question_snapshot ?? null,
        content: data.content,
        dateKey: toDateKeyIST(data.updated_at),
        replies,
      },
    };
  }

  const { data } = await supabase
    .from("custom_plan_activities")
    .select("id, title, details, reflection_content, completed_at")
    .eq("id", reflectionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!data || !data.reflection_content || !data.completed_at) {
    return { ok: false, preview: null, error: "Reflection not found." };
  }

  return {
    ok: true,
    preview: {
      kind: "custom",
      reflectionId: data.id,
      title: data.title,
      question: data.details ?? null,
      content: data.reflection_content,
      dateKey: toDateKeyIST(data.completed_at),
      replies,
    },
  };
}

export async function sendAnnouncementAction(input: {
  batchId: string | null;
  title: string;
  message: string;
  clientRequestId: string;
}): Promise<{
  ok: boolean;
  error?: string;
  recipientCount?: number;
  alreadySent?: boolean;
}> {
  const title = input.title.trim();
  const message = input.message.trim();

  if (!title || title.length > 120) {
    return { ok: false, error: "Title must be between 1 and 120 characters." };
  }
  if (!message || message.length > 2000) {
    return { ok: false, error: "Message must be between 1 and 2000 characters." };
  }
  if (!input.clientRequestId) {
    return { ok: false, error: "Missing request identifier. Please try again." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated || profileRes.profile.role !== "admin") {
    return { ok: false, error: "Admin access is required." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_send_announcement", {
    p_batch_id: input.batchId || null,
    p_title: title,
    p_body: message,
    p_client_request_id: input.clientRequestId,
  });

  if (error) {
    console.error("[notifications] send announcement failed:", error);
    return { ok: false, error: "Could not send announcement right now." };
  }

  const row = Array.isArray(data) ? data[0] : data;
  const recipientCount = Number(
    (row as { recipient_count?: number } | null)?.recipient_count ?? 0
  );
  const alreadySent = Boolean(
    (row as { already_sent?: boolean } | null)?.already_sent
  );

  revalidatePath("/");
  revalidatePath("/admin");

  return { ok: true, recipientCount, alreadySent };
}

export async function replyToReflectionAction(input: {
  reflectionKind: "activity" | "meeting" | "custom";
  reflectionId: string;
  replyText: string;
  clientRequestId?: string;
}): Promise<{
  ok: boolean;
  error?: string;
  reply?: ReflectionReply;
}> {
  const replyText = input.replyText.trim();
  if (!replyText || replyText.length > 2000) {
    return { ok: false, error: "Reply must be between 1 and 2000 characters." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }

  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated || profileRes.profile.role !== "admin") {
    return { ok: false, error: "Admin access is required." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_reply_to_reflection", {
    p_reflection_kind: input.reflectionKind,
    p_reflection_id: input.reflectionId,
    p_reply_text: replyText,
    p_client_request_id: input.clientRequestId ?? null,
  });

  if (error) {
    console.error("[notifications] reply failed:", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
      kind: input.reflectionKind,
      reflectionId: input.reflectionId,
    });
    const msg = error.message || "Could not send reply.";
    if (error.code === "PGRST202") {
      return {
        ok: false,
        error: "Database migration 0029 has not been run yet.",
      };
    }
    if (msg.includes("Reflection not found or not visible")) {
      return {
        ok: false,
        error: "This reflection is not visible to admin or the youth is not approved.",
      };
    }
    return {
      ok: false,
      error: `Could not send reply: ${msg}`,
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  const reply: ReflectionReply = {
    id: (row as { reply_id?: string } | null)?.reply_id ?? crypto.randomUUID(),
    replyText: (row as { reply_text?: string } | null)?.reply_text ?? replyText,
    createdAt:
      (row as { created_at?: string } | null)?.created_at ??
      new Date().toISOString(),
  };

  revalidatePath("/");
  revalidatePath("/reflections");
  revalidatePath("/admin");

  return { ok: true, reply };
}
