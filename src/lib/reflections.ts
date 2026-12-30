import { io } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { getTodayIST, toDateKeyIST } from "@/lib/dates";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  LanguageCode,
  MyReflectionItem,
  ReflectionReply,
  SectionIconKey,
} from "@/types/nirman";

export interface MyReflectionsData {
  configured: boolean;
  authenticated: boolean;
  setupCompleted: boolean;
  isAdmin: boolean;
  language: LanguageCode;
  items: MyReflectionItem[];
}

function unwrapJoinedResource(rel: unknown): {
  title: string;
  sectionId: string | null;
} | null {
  if (!rel) return null;
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (!obj || typeof obj !== "object") return null;
  const r = obj as { title?: string; section_id?: string | null };
  if (!r.title) return null;
  return { title: r.title, sectionId: r.section_id ?? null };
}

function unwrapMeetingInfo(rel: unknown): {
  monthNumber: number | null;
  title: string | null;
} {
  if (!rel) return { monthNumber: null, title: null };
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (!obj || typeof obj !== "object") return { monthNumber: null, title: null };
  const m = obj as { month_number?: number; title?: string | null };
  return {
    monthNumber: typeof m.month_number === "number" ? m.month_number : null,
    title: m.title?.trim() || null,
  };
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
  const lang = profileRes.profile.language;
  const todayIST = getTodayIST();

  const [sectionsRes, activityRes, meetingRes, customRes, repliesRes] =
    await Promise.all([
      supabase
        .from("resource_sections")
        .select("id, name_en, name_hi, name_mr, icon"),
      supabase
        .from("reflections")
        .select("id, content, question_snapshot, completed_at, resources(title, section_id)")
        .eq("user_id", userId)
        .order("completed_at", { ascending: false }),
      supabase
        .from("meeting_reflections")
        .select("id, question_snapshot, content, updated_at, monthly_meetings(month_number, title)")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false }),
      supabase
        .from("custom_plan_activities")
        .select("id, title, details, reflection_content, completed_at")
        .eq("user_id", userId)
        .not("completed_at", "is", null)
        .order("completed_at", { ascending: false }),
      supabase
        .from("reflection_replies")
        .select("id, reflection_kind, reflection_id, reply_text, created_at")
        .eq("youth_id", userId)
        .order("created_at", { ascending: true }),
    ]);

  const repliesMap = new Map<string, ReflectionReply[]>();
  for (const r of repliesRes.data ?? []) {
    const key = `${r.reflection_kind}:${r.reflection_id}`;
    const list = repliesMap.get(key) ?? [];
    list.push({
      id: r.id,
      replyText: r.reply_text,
      createdAt: r.created_at,
    });
    repliesMap.set(key, list);
  }

  const secMap = new Map<
    string,
    { name: string; icon: SectionIconKey }
  >();
  for (const s of sectionsRes.data ?? []) {
    const name =
      lang === "hi"
        ? s.name_hi?.trim() || s.name_en
        : lang === "mr"
        ? s.name_mr?.trim() || s.name_en
        : s.name_en;
    secMap.set(s.id, { name, icon: s.icon as SectionIconKey });
  }

  const items: MyReflectionItem[] = [];

  for (const row of activityRes.data ?? []) {
    const res = unwrapJoinedResource(row.resources);
    if (!res) continue;
    const dateKey = toDateKeyIST(row.completed_at);
    if (dateKey > todayIST) continue;
    const sec = res.sectionId ? secMap.get(res.sectionId) : undefined;
    items.push({
      id: `act-${row.id}`,
      kind: "activity",
      title: res.title,
      typeLabel: sec?.name ?? "Resource",
      sectionName: sec?.name ?? "Resource",
      sectionIcon: sec?.icon ?? "leaf",
      question: row.question_snapshot ?? null,
      content: row.content,
      dateKey,
      timestamp: row.completed_at,
      replies: repliesMap.get(`activity:${row.id}`) ?? [],
    });
  }

  for (const row of meetingRes.data ?? []) {
    const mtgInfo = unwrapMeetingInfo(row.monthly_meetings);
    const dateKey = toDateKeyIST(row.updated_at);
    if (dateKey > todayIST) continue;
    items.push({
      id: `mtg-${row.id}`,
      kind: "meeting",
      title:
        mtgInfo.title ||
        (mtgInfo.monthNumber
          ? `Month ${mtgInfo.monthNumber} Meeting`
          : "Monthly Meeting"),
      typeLabel: "meeting",
      question: row.question_snapshot,
      content: row.content,
      dateKey,
      timestamp: row.updated_at,
      replies: repliesMap.get(`meeting:${row.id}`) ?? [],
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
      replies: repliesMap.get(`custom:${row.id}`) ?? [],
    });
  }

  items.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return {
    configured: true,
    authenticated: true,
    setupCompleted: profileRes.setupCompleted,
    isAdmin: false,
    language: lang,
    items,
  };
}
