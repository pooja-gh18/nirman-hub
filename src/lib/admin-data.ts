import { io } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { getAdminReportedMessages } from "@/lib/community";
import { getTodayIST } from "@/lib/dates";
import { getAdminBatchPhotos } from "@/lib/photos";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  AdminApprovalRequest,
  AdminBatchSummary,
  AdminMeetingAttendee,
  AdminMonthlyMeeting,
  AdminPreworkshopItem,
  AdminReportedMessage,
  AdminYouthProgress,
  BatchPhotoItem,
  LanguageCode,
  ResourceContentType,
  ResourceItem,
  ResourceSection,
  ResourceType,
  SectionIconKey,
} from "@/types/nirman";

export interface AdminDashboardData {
  configured: boolean;
  authenticated: boolean;
  isAdmin: boolean;
  adminUserId: string;
  todayIST: string;
  sections: ResourceSection[];
  batches: AdminBatchSummary[];
  selectedBatchId: string | null;
  preworkshopItems: AdminPreworkshopItem[];
  youthProgress: AdminYouthProgress[];
  monthlyMeetings: AdminMonthlyMeeting[];
  batchPhotos: BatchPhotoItem[];
  reportedMessages: AdminReportedMessage[];
  resources: ResourceItem[];
}

type JoinedResource = {
  id: string;
  sectionId: string;
  sectionName: string;
  sectionIcon: SectionIconKey;
  type: ResourceType;
  contentType: ResourceContentType;
  title: string;
  link: string | null;
};

function unwrapResource(
  rel: unknown,
  sectionMap: Map<string, ResourceSection>
): JoinedResource | null {
  if (!rel) return null;
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (!obj || typeof obj !== "object") return null;
  const r = obj as {
    id?: string;
    section_id?: string;
    content_type?: string;
    title?: string;
    link?: string | null;
  };
  if (!r.id || !r.title) return null;
  const sec = r.section_id ? sectionMap.get(r.section_id) : undefined;
  return {
    id: r.id,
    sectionId: r.section_id ?? "",
    sectionName: sec?.nameEn ?? "Resource",
    sectionIcon: sec?.icon ?? "leaf",
    type: (sec?.slug as ResourceType) || "article",
    contentType: (r.content_type as ResourceContentType) ?? "link",
    title: r.title,
    link: r.link ?? null,
  };
}

export async function getAdminDashboardData(
  requestedBatchId?: string | null
): Promise<AdminDashboardData> {
  const todayIST = getTodayIST();
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      authenticated: false,
      isAdmin: false,
      adminUserId: "",
      todayIST,
      sections: [],
      batches: [],
      selectedBatchId: null,
      preworkshopItems: [],
      youthProgress: [],
      monthlyMeetings: [],
      batchPhotos: [],
      reportedMessages: [],
      resources: [],
    };
  }

  await io();
  const profileRes = await getCurrentProfileResult();

  if (!profileRes.authenticated) {
    return {
      configured: true,
      authenticated: false,
      isAdmin: false,
      adminUserId: "",
      todayIST,
      sections: [],
      batches: [],
      selectedBatchId: null,
      preworkshopItems: [],
      youthProgress: [],
      monthlyMeetings: [],
      batchPhotos: [],
      reportedMessages: [],
      resources: [],
    };
  }

  if (profileRes.profile.role !== "admin") {
    return {
      configured: true,
      authenticated: true,
      isAdmin: false,
      adminUserId: profileRes.profile.id,
      todayIST,
      sections: [],
      batches: [],
      selectedBatchId: null,
      preworkshopItems: [],
      youthProgress: [],
      monthlyMeetings: [],
      batchPhotos: [],
      reportedMessages: [],
      resources: [],
    };
  }

  const supabase = await createClient();

  const [sectionsRes, batchRes, resourcesRes, reportedMessages] = await Promise.all([
    supabase
      .from("resource_sections")
      .select("id, slug, name_en, name_hi, name_mr, icon, sort_order, is_active")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase.rpc("admin_get_batch_progress"),
    supabase
      .from("resources")
      .select("id, section_id, content_type, instructions, title, link, is_archived")
      .eq("is_archived", false)
      .order("title", { ascending: true }),
    getAdminReportedMessages(),
  ]);

  const sections: ResourceSection[] = (sectionsRes.data ?? []).map((s) => ({
    id: s.id,
    slug: s.slug,
    nameEn: s.name_en,
    nameHi: s.name_hi ?? null,
    nameMr: s.name_mr ?? null,
    icon: s.icon as SectionIconKey,
    sortOrder: s.sort_order ?? 0,
    isActive: Boolean(s.is_active),
  }));
  const sectionMap = new Map(sections.map((s) => [s.id, s]));

  const batches: AdminBatchSummary[] = (batchRes.data ?? []).map(
    (b: {
      batch_id: string;
      batch_name: string;
      workshop1_date: string;
      workshop2_date: string;
      youth_count: number;
      total_completions: number;
      custom_count?: number;
      section_counts?: Record<string, number> | null;
    }) => ({
      batchId: b.batch_id,
      batchName: b.batch_name,
      workshop1Date: b.workshop1_date,
      workshop2Date: b.workshop2_date,
      youthCount: Number(b.youth_count ?? 0),
      totalCompletions: Number(b.total_completions ?? 0),
      booksCount: 0,
      moviesCount: 0,
      articlesCount: 0,
      videosCount: 0,
      customCount: Number(b.custom_count ?? 0),
      sectionCounts: (b.section_counts ?? {}) as Record<string, number>,
    })
  );

  const selectedBatchId =
    batches.find((b) => b.batchId === requestedBatchId)?.batchId ??
    batches[0]?.batchId ??
    null;

  let preworkshopItems: AdminPreworkshopItem[] = [];
  let youthProgress: AdminYouthProgress[] = [];
  let monthlyMeetings: AdminMonthlyMeeting[] = [];
  let batchPhotos: BatchPhotoItem[] = [];

  if (selectedBatchId) {
    const [preRes, youthRes, meetingsRes, photosRes] = await Promise.all([
      supabase
        .from("preworkshop_items")
        .select(
          "id, batch_id, resource_id, due_date, sort_order, resources(id, section_id, content_type, title, link)"
        )
        .eq("batch_id", selectedBatchId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase.rpc("admin_get_youth_progress", {
        p_batch_id: selectedBatchId,
      }),
      supabase.rpc("admin_get_batch_meeting_attendance", {
        p_batch_id: selectedBatchId,
      }),
      getAdminBatchPhotos(selectedBatchId, profileRes.profile.id),
    ]);
    batchPhotos = photosRes;

    const meetingByMonth = new Map<number, AdminMonthlyMeeting>();
    for (const row of (meetingsRes.data ?? []) as {
      meeting_id: string;
      month_number: number;
      meeting_date: string | null;
      meeting_time: string | null;
      meeting_link: string | null;
      reflection_question_en: string | null;
      reflection_question_hi: string | null;
      reflection_question_mr: string | null;
      attendee_count: number;
      attendees: { user_id: string; full_name: string; attended_at: string }[] | null;
    }[]) {
      const attendees: AdminMeetingAttendee[] = (row.attendees ?? []).map((a) => ({
        userId: a.user_id,
        fullName: a.full_name || "Nirman Youth",
        attendedAt: a.attended_at,
      }));
      meetingByMonth.set(row.month_number, {
        meetingId: row.meeting_id,
        monthNumber: row.month_number,
        meetingDate: row.meeting_date ?? null,
        meetingTime: row.meeting_time ? row.meeting_time.slice(0, 5) : null,
        meetingLink: row.meeting_link ?? null,
        reflectionQuestionEn: row.reflection_question_en ?? null,
        reflectionQuestionHi: row.reflection_question_hi ?? null,
        reflectionQuestionMr: row.reflection_question_mr ?? null,
        attendeeCount: Number(row.attendee_count ?? 0),
        attendees,
      });
    }

    monthlyMeetings = Array.from({ length: 12 }, (_, idx) => {
      const monthNumber = idx + 1;
      return (
        meetingByMonth.get(monthNumber) ?? {
          meetingId: null,
          monthNumber,
          meetingDate: null,
          meetingTime: null,
          meetingLink: null,
          reflectionQuestionEn: null,
          reflectionQuestionHi: null,
          reflectionQuestionMr: null,
          attendeeCount: 0,
          attendees: [],
        }
      );
    });

    preworkshopItems = (preRes.data ?? [])
      .map((row): AdminPreworkshopItem | null => {
        const res = unwrapResource(row.resources, sectionMap);
        if (!res) return null;
        return {
          id: row.id,
          batchId: row.batch_id,
          resourceId: row.resource_id,
          type: res.type,
          sectionId: res.sectionId,
          sectionName: res.sectionName,
          sectionIcon: res.sectionIcon,
          contentType: res.contentType,
          title: res.title,
          link: res.link,
          dueDate: row.due_date ?? null,
          sortOrder: row.sort_order ?? 0,
        };
      })
      .filter((x): x is AdminPreworkshopItem => x !== null);

    youthProgress = (youthRes.data ?? []).map(
      (y: {
        user_id: string;
        full_name: string | null;
        email: string | null;
        phone: string | null;
        language: string | null;
        setup_completed: boolean;
        planned_count: number;
        completed_count: number;
        custom_count?: number;
        section_counts?: Record<string, number> | null;
        has_written_letter: boolean;
      }) => ({
        userId: y.user_id,
        fullName: y.full_name || "Unnamed Youth",
        email: y.email || "",
        phone: y.phone || "",
        language: ((y.language as LanguageCode | null) ?? "en") as LanguageCode,
        setupCompleted: Boolean(y.setup_completed),
        plannedCount: Number(y.planned_count ?? 0),
        completedCount: Number(y.completed_count ?? 0),
        booksCount: 0,
        moviesCount: 0,
        articlesCount: 0,
        videosCount: 0,
        customCount: Number(y.custom_count ?? 0),
        sectionCounts: (y.section_counts ?? {}) as Record<string, number>,
        hasWrittenLetter: Boolean(y.has_written_letter),
      })
    );
  }

  const resources: ResourceItem[] = (resourcesRes.data ?? []).map((r) => {
    const sec = sectionMap.get(r.section_id);
    return {
      id: r.id,
      type: (sec?.slug as ResourceType) || "article",
      sectionId: r.section_id,
      sectionName: sec?.nameEn ?? "Resource",
      sectionIcon: sec?.icon ?? "leaf",
      contentType: (r.content_type as ResourceContentType) ?? "link",
      instructions: r.instructions ?? null,
      title: r.title,
      link: r.link ?? null,
    };
  });

  return {
    configured: true,
    authenticated: true,
    isAdmin: true,
    adminUserId: profileRes.profile.id,
    todayIST,
    sections,
    batches,
    selectedBatchId,
    preworkshopItems,
    youthProgress,
    monthlyMeetings,
    batchPhotos,
    reportedMessages,
    resources,
  };
}

export async function getAdminPendingRequestsCount(): Promise<number> {
  if (!isSupabaseConfigured()) return 0;
  await io();
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated || profileRes.profile.role !== "admin") return 0;

  const supabase = await createClient();
  const { count } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "youth")
    .eq("setup_completed", true)
    .eq("approval_status", "pending");

  return count ?? 0;
}

export async function getAdminApprovalRequestsData(): Promise<{
  configured: boolean;
  authenticated: boolean;
  isAdmin: boolean;
  requests: AdminApprovalRequest[];
}> {
  if (!isSupabaseConfigured()) {
    return { configured: false, authenticated: false, isAdmin: false, requests: [] };
  }

  await io();
  const profileRes = await getCurrentProfileResult();
  if (!profileRes.authenticated) {
    return { configured: true, authenticated: false, isAdmin: false, requests: [] };
  }
  if (profileRes.profile.role !== "admin") {
    return { configured: true, authenticated: true, isAdmin: false, requests: [] };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_get_approval_requests");

  if (error) {
    console.error("[admin] failed to load approval requests:", error);
    return { configured: true, authenticated: true, isAdmin: true, requests: [] };
  }

  const requests: AdminApprovalRequest[] = (
    (data ?? []) as {
      user_id: string;
      full_name: string;
      email: string;
      phone: string;
      batch_name: string;
      approval_status: string;
      requested_at: string;
      reviewed_at: string | null;
    }[]
  ).map((r) => ({
    userId: r.user_id,
    fullName: r.full_name,
    email: r.email,
    phone: r.phone,
    batchName: r.batch_name,
    approvalStatus: r.approval_status === "rejected" ? "rejected" : "pending",
    requestedAt: r.requested_at,
    reviewedAt: r.reviewed_at ?? null,
  }));

  return { configured: true, authenticated: true, isAdmin: true, requests };
}
