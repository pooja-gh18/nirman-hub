import { io } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { NotificationItem, NotificationType } from "@/types/nirman";

export interface NotificationsSummary {
  items: NotificationItem[];
  unreadCount: number;
  error?: string | null;
}

export async function getUserNotificationsData(
  limit = 30
): Promise<NotificationsSummary> {
  if (!isSupabaseConfigured()) {
    return { items: [], unreadCount: 0, error: null };
  }

  await io();
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated || profileRes.profile.role !== "youth") {
    return { items: [], unreadCount: 0, error: null };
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
    console.error("[notifications] failed to load list:", listRes.error);
    return {
      items: [],
      unreadCount: 0,
      error: listRes.error.message || "Could not load notifications.",
    };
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
    items,
    unreadCount: countRes.count ?? items.filter((n) => !n.readAt).length,
  };
}
