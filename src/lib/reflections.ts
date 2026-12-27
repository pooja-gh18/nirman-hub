import { io } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { getTodayIST, toDateKeyIST } from "@/lib/dates";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  LanguageCode,
  MyReflectionItem,
  ResourceType,
} from "@/types/nirman";

export interface MyReflectionsData {
  configured: boolean;
  authenticated: boolean;
  setupCompleted: boolean;
  isAdmin: boolean;
  language: LanguageCode;
  items: MyReflectionItem[];
}

function unwrapResource(rel: unknown): { title: string; type: ResourceType } | null {
  if (!rel) return null;
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (!obj || typeof obj !== "object") return null;
  const r = obj as { title?: string; type?: ResourceType };
  if (!r.title || !r.type) return null;
  return { title: r.title, type: r.type };
}

function unwrapMeetingMonth(rel: unknown): number | null {
  if (!rel) return null;
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (!obj || typeof obj !== "object") return null;
  const m = obj as { month_number?: number };
  return typeof m.month_number === "number" ? m.month_number : null;
}

export async function getMyReflectionsData(): Promise<MyReflectionsData> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      setupCompleted: true,
      isAdmin: false,
      language: "en",
      items: [],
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
      items: [],
    };
  }

  if (profileRes.profile.role === "admin") {
    return {
      configured: true,
      authenticated: true,
      setupCompleted: true,
      isAdmin: true,
      language: profileRes.profile.language,
      items: [],
    };
  }

  const supabase = await createClient();
  const userId = profileRes.profile.id;
  const todayIST = getTodayIST();

  const [activityRes, meetingRes, customRes] = await Promise.all([
    supabase
      .from("reflections")
      .select("id, content, completed_at, resources(title, type)")
      .eq("user_id", userId)
      .order("completed_at", { ascending: false }),
    supabase
      .from("meeting_reflections")
      .select("id, question_snapshot, content, updated_at, monthly_meetings(month_number)")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("custom_plan_activities")
      .select("id, title, details, reflection_content, completed_at")
      .eq("user_id", userId)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false }),
  ]);

  const items: MyReflectionItem[] = [];

  for (const row of activityRes.data ?? []) {
    const res = unwrapResource(row.resources);
    if (!res) continue;
    const dateKey = toDateKeyIST(row.completed_at);
    if (dateKey > todayIST) continue;
    items.push({
      id: `act-${row.id}`,
      kind: "activity",
      title: res.title,
      typeLabel: res.type,
      question: null,
      content: row.content,
      dateKey,
      timestamp: row.completed_at,
    });
  }

  for (const row of meetingRes.data ?? []) {
    const monthNumber = unwrapMeetingMonth(row.monthly_meetings);
    const dateKey = toDateKeyIST(row.updated_at);
    if (dateKey > todayIST) continue;
    items.push({
      id: `mtg-${row.id}`,
      kind: "meeting",
      title: monthNumber ? `Month ${monthNumber} Meeting` : "Monthly Meeting",
      typeLabel: "meeting",
      question: row.question_snapshot,
      content: row.content,
      dateKey,
      timestamp: row.updated_at,
    });
  }

  for (const row of customRes.data ?? []) {
    if (!row.completed_at || !row.reflection_content) continue;
    const dateKey = toDateKeyIST(row.completed_at);
    if (dateKey > todayIST) continue;
    items.push({
      id: `cus-${row.id}`,
      kind: "custom",
      title: row.title,
      typeLabel: "custom",
      question: row.details ?? null,
      content: row.reflection_content,
      dateKey,
      timestamp: row.completed_at,
    });
  }

  items.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return {
    configured: true,
    authenticated: true,
    setupCompleted: profileRes.setupCompleted,
    isAdmin: false,
    language: profileRes.profile.language,
    items,
  };
}
