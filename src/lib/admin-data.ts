import { io } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import { getAdminReportedMessages } from "@/lib/community";
import { getTodayIST } from "@/lib/dates";
import { getAdminBatchPhotos } from "@/lib/photos";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  AdminBatchSummary,
  AdminMeetingAttendee,
  AdminMonthlyMeeting,
  AdminPreworkshopItem,
  AdminReportedMessage,
  AdminYouthProgress,
  BatchPhotoItem,
  LanguageCode,
  ResourceItem,
  ResourceType,
} from "@/types/nirman";

export interface AdminDashboardData {
  configured: boolean;
  authenticated: boolean;
  isAdmin: boolean;
  adminUserId: string;
  todayIST: string;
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
  type: ResourceType;
  title: string;
  link: string | null;
};

function unwrapResource(rel: unknown): JoinedResource | null {
  if (!rel) return null;
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (!obj || typeof obj !== "object") return null;
  const r = obj as Partial<JoinedResource>;
  if (!r.id || !r.type || !r.title) return null;
  return {
    id: r.id,
    type: r.type,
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

  const [batchRes, resourcesRes, reportedMessages] = await Promise.all([
    supabase.rpc("admin_get_batch_progress"),
    supabase
      .from("resources")
      .select("id, type, title, link")
      .order("type", { ascending: true })
      .order("title", { ascending: true }),
    getAdminReportedMessages(),
  ]);

  const batches: AdminBatchSummary[] = (batchRes.data ?? []).map(
    (b: {
      batch_id: string;
      batch_name: string;
      workshop1_date: string;
      workshop2_date: string;
      youth_count: number;
      total_completions: number;
      total_points: number;
      books_count: number;
      movies_count: number;
      articles_count: number;
      videos_count: number;
      custom_count?: number;
    }) => ({
      batchId: b.batch_id,
      batchName: b.batch_name,
      workshop1Date: b.workshop1_date,
      workshop2Date: b.workshop2_date,
      youthCount: Number(b.youth_count ?? 0),
      totalCompletions: Number(b.total_completions ?? 0),
      totalPoints: Number(b.total_points ?? 0),
      booksCount: Number(b.books_count ?? 0),
      moviesCount: Number(b.movies_count ?? 0),
      articlesCount: Number(b.articles_count ?? 0),
      videosCount: Number(b.videos_count ?? 0),
      customCount: Number(b.custom_count ?? 0),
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
          "id, batch_id, resource_id, due_date, sort_order, resources(id, type, title, link)"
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
      .map((row) => {
        const res = unwrapResource(row.resources);
        if (!res) return null;
        return {
          id: row.id,
          batchId: row.batch_id,
          resourceId: row.resource_id,
          type: res.type,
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
        points: number;
        books_count: number;
        movies_count: number;
        articles_count: number;
        videos_count: number;
        custom_count?: number;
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
        points: Number(y.points ?? 0),
        booksCount: Number(y.books_count ?? 0),
        moviesCount: Number(y.movies_count ?? 0),
        articlesCount: Number(y.articles_count ?? 0),
        videosCount: Number(y.videos_count ?? 0),
        customCount: Number(y.custom_count ?? 0),
        hasWrittenLetter: Boolean(y.has_written_letter),
      })
    );
  }

  const resources: ResourceItem[] = (resourcesRes.data ?? []).map((r) => ({
    id: r.id,
    type: r.type as ResourceType,
    title: r.title,
    link: r.link ?? null,
  }));

  return {
    configured: true,
    authenticated: true,
    isAdmin: true,
    adminUserId: profileRes.profile.id,
    todayIST,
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
