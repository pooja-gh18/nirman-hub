import { io } from "next/cache";
import { getCurrentProfileResult } from "@/lib/auth";
import {
  computeJourneyPhase,
  getLetterUnlockDate,
  getMonthCalendarLabel,
  getMonthNumberFromDates,
  getTodayIST,
  toDateKeyIST,
} from "@/lib/dates";
import {
  DUMMY_ACTIVITIES,
  DUMMY_JOURNEY_MONTHS,
  DUMMY_PREWORKSHOP_SUMMARY,
  getDummyHomeStats,
} from "@/lib/dummy-data";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  ActivityItem,
  Batch,
  HomeStats,
  JourneyMonth,
  JourneyPhase,
  JourneyReflectionEntry,
  LetterState,
  ResourceContentType,
  ResourceItem,
  ResourceSection,
  ResourceType,
  SectionCountStat,
  SectionIconKey,
  YouthProfile,
} from "@/types/nirman";

const MONTH_THEMES = [
  { title: "First Steps & Awareness", prompt: "What surprised you most about your daily habits this month?" },
  { title: "Listening to Society", prompt: "Share one real-life story from your community that moved you." },
  { title: "Values in Action", prompt: "Which value felt hardest to practice this month, and why?" },
  { title: "Economy & Empathy", prompt: "How did your readings shape the way you think about livelihoods?" },
  { title: "Field Exposure", prompt: "Describe a small problem around you that deserves patience." },
  { title: "Halfway Pause", prompt: "Six months after Workshop .1, what has quietly shifted in you?" },
  { title: "Health & Balance", prompt: "How are you caring for your mind and body alongside your goals?" },
  { title: "Courage to Ask", prompt: "What difficult question are you learning to sit with?" },
  { title: "Working Together", prompt: "Who challenged or inspired you in your peer circle recently?" },
  { title: "Choosing Depth", prompt: "Which theme from this year do you want to explore much deeper?" },
  { title: "Preparing for .2", prompt: "What honest update do you want to bring back to your batch?" },
  { title: "Closing the Circle", prompt: "Before opening your Letter to Self, what are you grateful for?" },
];

type JoinedSection = {
  id: string;
  slug: string;
  name_en: string;
  name_hi: string | null;
  name_mr: string | null;
  icon: SectionIconKey;
};

type JoinedResource = {
  id: string;
  type: ResourceType;
  sectionId: string;
  sectionName: string;
  sectionIcon: SectionIconKey;
  contentType: ResourceContentType;
  instructions: string | null;
  title: string;
  link: string | null;
};

function unwrapResource(
  rel: unknown,
  sectionMap: Map<string, JoinedSection>
): JoinedResource | null {
  if (!rel) return null;
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (!obj || typeof obj !== "object") return null;
  const r = obj as {
    id?: string;
    section_id?: string;
    content_type?: string;
    instructions?: string | null;
    title?: string;
    link?: string | null;
  };
  if (!r.id || !r.title) return null;
  const sec = r.section_id ? sectionMap.get(r.section_id) : undefined;
  return {
    id: r.id,
    type: (sec?.slug as ResourceType) || "article",
    sectionId: r.section_id ?? "",
    sectionName: sec?.name_en ?? "Resource",
    sectionIcon: sec?.icon ?? "leaf",
    contentType: (r.content_type as ResourceContentType) ?? "link",
    instructions: r.instructions ?? null,
    title: r.title,
    link: r.link ?? null,
  };
}

export interface UserJourneyBundle {
  configured: boolean;
  authenticated: boolean;
  setupCompleted: boolean;
  profile: YouthProfile;
  avatarUrl: string | null;
  bannerUrl: string | null;
  batch: Batch | null;
  todayIST: string;
  phase: JourneyPhase;
  activities: ActivityItem[];
  resources: ResourceItem[];
  sections: ResourceSection[];
  stats: HomeStats;
  journeyMonths: JourneyMonth[];
  preworkshopSummary: {
    title: string;
    status: "completed" | "pending";
    completedCount: number;
    totalCount: number;
    note: string;
    reflections: JourneyReflectionEntry[];
  };
  letter: LetterState;
}

export async function getUserJourneyData(): Promise<UserJourneyBundle> {
  // Stage 1 fallback if .env.local isn't configured
  if (!isSupabaseConfigured()) {
    const todayIST = getTodayIST();
    const profileRes = await getCurrentProfileResult();
    const dummyStats = getDummyHomeStats(DUMMY_ACTIVITIES);
    return {
      configured: false,
      authenticated: false,
      setupCompleted: true,
      profile: profileRes.profile,
      avatarUrl: null,
      bannerUrl: null,
      batch: {
        id: "batch-14",
        name: "NIRMAN Batch 14",
        workshop1Date: "2026-11-15",
        workshop2Date: "2027-11-15",
      },
      todayIST,
      phase: "active_plan",
      activities: DUMMY_ACTIVITIES,
      resources: [],
      sections: [],
      stats: { ...dummyStats, videosCompleted: 0, pendingPreworkshopCount: 0, sectionCounts: [] },
      journeyMonths: DUMMY_JOURNEY_MONTHS,
      preworkshopSummary: { ...DUMMY_PREWORKSHOP_SUMMARY, reflections: [] },
      letter: {
        status: "sealed_until_w2",
        workshop1Date: "2026-11-15",
        workshop2Date: "2027-11-15",
        unlockDate: getLetterUnlockDate("2026-11-15"),
        content: null,
        writtenAt: null,
      },
    };
  }

  await io();
  const todayIST = getTodayIST();
  const profileRes = await getCurrentProfileResult();

  if (!profileRes.authenticated) {
    return {
      configured: true,
      authenticated: false,
      setupCompleted: false,
      profile: profileRes.profile,
      avatarUrl: null,
      bannerUrl: null,
      batch: null,
      todayIST,
      phase: "preworkshop",
      activities: [],
      resources: [],
      sections: [],
      stats: {
        booksCompleted: 0,
        moviesCompleted: 0,
        articlesCompleted: 0,
        videosCompleted: 0,
        totalCompleted: 0,
        totalPlanned: 0,
        pendingPreworkshopCount: 0,
        sectionCounts: [],
      },
      journeyMonths: [],
      preworkshopSummary: {
        title: "Pre-workshop",
        status: "pending",
        completedCount: 0,
        totalCount: 0,
        note: "Sign in to view your batch's pre-workshop items.",
        reflections: [],
      },
      letter: {
        status: "locked_before_w1",
        workshop1Date: null,
        workshop2Date: null,
        unlockDate: null,
        content: null,
        writtenAt: null,
      },
    };
  }

  const supabase = await createClient();
  const userId = profileRes.profile.id;
  const batchId = profileRes.profile.batchId;

  // Reuse batch details joined in getCurrentProfileResult() to avoid an extra DB round trip
  const batch: Batch | null = profileRes.batch;

  const phase = computeJourneyPhase(
    todayIST,
    batch?.workshop1Date ?? null,
    batch?.workshop2Date ?? null
  );

  // Run independent queries in parallel (all RLS-scoped to the signed-in user)
  const [sectionsRes, preRes, planRes, reflRes, resourcesRes, hasLetterRes, meetingsRes, attendanceRes, meetingReflsRes, customRes] =
    await Promise.all([
      supabase
        .from("resource_sections")
        .select("id, slug, name_en, name_hi, name_mr, icon, sort_order, is_active")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      batchId
        ? supabase
            .from("preworkshop_items")
            .select("id, resource_id, due_date, sort_order, resources(id, section_id, content_type, instructions, title, link)")
            .eq("batch_id", batchId)
            .order("sort_order", { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("plan_items")
        .select("id, resource_id, planned_date, month_number, resources(id, section_id, content_type, instructions, title, link)")
        .eq("user_id", userId)
        .order("planned_date", { ascending: true, nullsFirst: false }),
      supabase
        .from("reflections")
        .select("id, resource_id, plan_item_id, preworkshop_item_id, content, question_snapshot, completed_at, resources(id, section_id, content_type, instructions, title, link)")
        .eq("user_id", userId)
        .order("completed_at", { ascending: false }),
      phase === "preworkshop"
        ? Promise.resolve({ data: [], error: null })
        : supabase
            .from("resources")
            .select("id, section_id, content_type, instructions, title, link, is_archived")
            .eq("is_archived", false)
            .order("title", { ascending: true }),
      supabase.rpc("has_written_letter"),
      batchId
        ? supabase
            .from("monthly_meetings")
            .select("id, month_number, title, meeting_date, meeting_time, meeting_link, reflection_question_en, reflection_question_hi, reflection_question_mr, is_cancelled, cancelled_at")
            .eq("batch_id", batchId)
            .order("meeting_date", { ascending: true, nullsFirst: false })
            .order("meeting_time", { ascending: true, nullsFirst: false })
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("meeting_attendance")
        .select("meeting_id, attended_at")
        .eq("user_id", userId),
      supabase
        .from("meeting_reflections")
        .select("id, meeting_id, question_snapshot, content, updated_at")
        .eq("user_id", userId),
      phase === "preworkshop"
        ? Promise.resolve({ data: [], error: null })
        : supabase
            .from("custom_plan_activities")
            .select("id, month_number, title, details, planned_date, reflection_content, completed_at")
            .eq("user_id", userId)
            .order("planned_date", { ascending: true }),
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
  const sectionMap = new Map<string, JoinedSection>();
  for (const s of sectionsRes.data ?? []) {
    sectionMap.set(s.id, s as JoinedSection);
  }
  const activeSectionIds = new Set(sections.filter((s) => s.isActive).map((s) => s.id));

  const reflections = reflRes.data ?? [];
  const reflectionByResourceId = new Map<string, (typeof reflections)[number]>();
  for (const r of reflections) {
    reflectionByResourceId.set(r.resource_id, r);
  }

  const preItems = preRes.data ?? [];
  const planItems = planRes.data ?? [];

  const activities: ActivityItem[] = [];
  const seenResourceIds = new Set<string>();

  // 1. Pre-workshop items (always visible before W1; unfinished stay visible forever!)
  let preCompleted = 0;
  let prePending = 0;
  const preReflections: JourneyReflectionEntry[] = [];

  for (const row of preItems) {
    const resource = unwrapResource(row.resources, sectionMap);
    if (!resource) continue;
    const refl = reflectionByResourceId.get(resource.id);
    const isCompleted = Boolean(refl);
    if (isCompleted) {
      preCompleted += 1;
      if (refl) {
        preReflections.push({
          id: refl.id,
          title: resource.title,
          type: resource.type,
          sectionName: resource.sectionName,
          questionSnapshot: refl.question_snapshot ?? null,
          note: refl.content,
          submittedAt: toDateKeyIST(refl.completed_at),
        });
      }
    } else {
      prePending += 1;
    }

    seenResourceIds.add(resource.id);
    activities.push({
      id: `pre-${row.id}`,
      resourceId: resource.id,
      type: resource.type,
      sectionId: resource.sectionId,
      sectionName: resource.sectionName,
      sectionIcon: resource.sectionIcon,
      contentType: resource.contentType,
      instructions: resource.instructions,
      title: resource.title,
      link: resource.link,
      phase: "preworkshop",
      preworkshopItemId: row.id,
      scheduledDate: row.due_date ?? null,
      status: isCompleted ? "completed" : "pending",
      reflection: refl
        ? {
            id: refl.id,
            submittedAt: toDateKeyIST(refl.completed_at),
            note: refl.content,
            questionSnapshot: refl.question_snapshot ?? null,
          }
        : undefined,
    });
  }

  // 2. Plan items (ONLY visible starting on or after workshop1_date)
  if (phase !== "preworkshop") {
    for (const row of planItems) {
      const resource = unwrapResource(row.resources, sectionMap);
      if (!resource || seenResourceIds.has(resource.id)) continue;
      const refl = reflectionByResourceId.get(resource.id);
      const isCompleted = Boolean(refl);
      const monthNumber =
        row.month_number ??
        (row.planned_date
          ? getMonthNumberFromDates(row.planned_date, batch?.workshop1Date ?? null)
          : 1);

      activities.push({
        id: `plan-${row.id}`,
        resourceId: resource.id,
        type: resource.type,
        sectionId: resource.sectionId,
        sectionName: resource.sectionName,
        sectionIcon: resource.sectionIcon,
        contentType: resource.contentType,
        instructions: resource.instructions,
        title: resource.title,
        link: resource.link,
        phase: "plan",
        planItemId: row.id,
        scheduledDate: row.planned_date ?? null,
        status: isCompleted ? "completed" : "pending",
        monthNumber,
        reflection: refl
          ? {
              id: refl.id,
              submittedAt: toDateKeyIST(refl.completed_at),
              note: refl.content,
              questionSnapshot: refl.question_snapshot ?? null,
            }
          : undefined,
      });
    }

    // 3. Youth's own custom activities ("My activities" — count in progress)
    for (const c of customRes.data ?? []) {
      const isCompleted = Boolean(c.completed_at);
      activities.push({
        id: `custom-${c.id}`,
        resourceId: "",
        type: "article",
        title: c.title,
        link: null,
        phase: "plan",
        isCustom: true,
        customActivityId: c.id,
        details: c.details ?? null,
        scheduledDate: c.planned_date,
        status: isCompleted ? "completed" : "pending",
        monthNumber: c.month_number,
        reflection:
          isCompleted && c.completed_at && c.reflection_content
            ? {
                id: `custom-refl-${c.id}`,
                submittedAt: toDateKeyIST(c.completed_at),
                note: c.reflection_content,
              }
            : undefined,
      });
    }
  }

  // Compute Home stats dynamically from resource_sections + reflections
  let booksCompleted = 0;
  let moviesCompleted = 0;
  let articlesCompleted = 0;
  let videosCompleted = 0;
  const countBySectionId = new Map<string, number>();

  for (const r of reflections) {
    const res = unwrapResource(r.resources, sectionMap);
    if (!res) continue;
    if (res.sectionId) {
      countBySectionId.set(res.sectionId, (countBySectionId.get(res.sectionId) ?? 0) + 1);
    }
    if (res.type === "book") booksCompleted += 1;
    else if (res.type === "movie") moviesCompleted += 1;
    else if (res.type === "article") articlesCompleted += 1;
    else if (res.type === "video") videosCompleted += 1;
  }

  const sectionCounts: SectionCountStat[] = sections
    .filter((s) => s.isActive || (countBySectionId.get(s.id) ?? 0) > 0)
    .map((s) => ({
      sectionId: s.id,
      nameEn: s.nameEn,
      nameHi: s.nameHi,
      nameMr: s.nameMr,
      icon: s.icon,
      count: countBySectionId.get(s.id) ?? 0,
    }));

  const completedCustomCount = (customRes.data ?? []).filter((c) =>
    Boolean(c.completed_at)
  ).length;

  const stats: HomeStats = {
    booksCompleted,
    moviesCompleted,
    articlesCompleted,
    videosCompleted,
    totalCompleted: reflections.length + completedCustomCount,
    totalPlanned: activities.length,
    pendingPreworkshopCount: prePending,
    sectionCounts,
  };

  // Build 12 Journey Months from real plan_items & reflections
  const currentMonthNum =
    phase === "preworkshop"
      ? 0
      : getMonthNumberFromDates(todayIST, batch?.workshop1Date ?? null);

  const attendanceByMeetingId = new Map<string, string>();
  for (const a of attendanceRes.data ?? []) {
    attendanceByMeetingId.set(a.meeting_id, a.attended_at);
  }

  const reflectionByMeetingId = new Map<
    string,
    { id: string; questionSnapshot: string; content: string; updatedAt: string }
  >();
  for (const mr of meetingReflsRes.data ?? []) {
    reflectionByMeetingId.set(mr.meeting_id, {
      id: mr.id,
      questionSnapshot: mr.question_snapshot,
      content: mr.content,
      updatedAt: mr.updated_at,
    });
  }

  const meetingsByMonth = new Map<number, NonNullable<JourneyMonth["meetings"]>>();
  for (const m of meetingsRes.data ?? []) {
    const attendedAt = attendanceByMeetingId.get(m.id) ?? null;
    const list = meetingsByMonth.get(m.month_number) ?? [];
    list.push({
      id: m.id,
      monthNumber: m.month_number,
      title: m.title?.trim() || `Month ${m.month_number} Meeting`,
      meetingDate: m.meeting_date ?? null,
      meetingTime: m.meeting_time ? m.meeting_time.slice(0, 5) : null,
      meetingLink: m.meeting_link ?? null,
      reflectionQuestionEn: m.reflection_question_en ?? null,
      reflectionQuestionHi: m.reflection_question_hi ?? null,
      reflectionQuestionMr: m.reflection_question_mr ?? null,
      isCancelled: Boolean(m.is_cancelled),
      cancelledAt: m.cancelled_at ?? null,
      attended: Boolean(attendedAt),
      attendedAt,
      reflection: reflectionByMeetingId.get(m.id) ?? null,
    });
    meetingsByMonth.set(m.month_number, list);
  }

  const journeyMonths: JourneyMonth[] = MONTH_THEMES.map((theme, idx) => {
    const monthNumber = idx + 1;
    const monthActs = activities.filter(
      (a) => a.phase === "plan" && a.monthNumber === monthNumber
    );
    const monthRefls: JourneyReflectionEntry[] = monthActs
      .filter((a) => a.status === "completed" && a.reflection)
      .map((a) => ({
        id: a.reflection!.id,
        title: a.title,
        type: a.type,
        note: a.reflection!.note,
        submittedAt: a.reflection!.submittedAt,
      }));

    const completedCount = monthRefls.length;
    const totalCount = monthActs.length;
    const monthMeetings = meetingsByMonth.get(monthNumber) ?? [];
    const activeMeetings = monthMeetings.filter((m) => !m.isCancelled);
    const nextMeeting =
      activeMeetings.find((m) => m.meetingDate && m.meetingDate >= todayIST) ??
      activeMeetings[0] ??
      null;

    let status: JourneyMonth["status"] = "upcoming";
    if (
      activeMeetings.some((m) => m.attended) ||
      (completedCount > 0 && completedCount >= totalCount)
    ) {
      status = "completed";
    } else if (
      monthNumber === currentMonthNum ||
      (totalCount > 0 && completedCount < totalCount)
    ) {
      status = "current";
    }

    return {
      monthNumber,
      label: `Month ${monthNumber}`,
      calendarLabel: getMonthCalendarLabel(batch?.workshop1Date ?? null, monthNumber),
      status,
      reflectionTitle: theme.title,
      reflectionPrompt: theme.prompt,
      reflectionNote:
        monthRefls.length > 0
          ? monthRefls.map((r) => `• ${r.title}: ${r.note}`).join("\n\n")
          : undefined,
      reflections: monthRefls,
      completedCount,
      totalCount,
      meeting: nextMeeting,
      meetings: monthMeetings,
    };
  });

  // Letter to Self state (unlocks 6 months after Workshop .1, enforced by DB RLS in Asia/Kolkata)
  const hasWritten = Boolean(hasLetterRes.data);
  const letterUnlockDate = getLetterUnlockDate(batch?.workshop1Date ?? null);
  const isLetterUnlocked = Boolean(
    letterUnlockDate && todayIST >= letterUnlockDate
  );

  let letter: LetterState = {
    status: "locked_before_w1",
    workshop1Date: batch?.workshop1Date ?? null,
    workshop2Date: batch?.workshop2Date ?? null,
    unlockDate: letterUnlockDate,
    content: null,
    writtenAt: null,
  };

  if (phase === "preworkshop") {
    letter.status = "locked_before_w1";
  } else if (!isLetterUnlocked) {
    letter.status = hasWritten ? "sealed_until_w2" : "can_write";
  } else {
    if (hasWritten) {
      const { data: letterRow } = await supabase
        .from("letters")
        .select("content, written_at")
        .eq("user_id", userId)
        .maybeSingle();

      letter = {
        status: letterRow ? "unlocked" : "sealed_until_w2",
        workshop1Date: batch?.workshop1Date ?? null,
        workshop2Date: batch?.workshop2Date ?? null,
        unlockDate: letterUnlockDate,
        content: letterRow?.content ?? null,
        writtenAt: letterRow?.written_at ? toDateKeyIST(letterRow.written_at) : null,
      };
    } else {
      letter.status = "locked_before_w1";
    }
  }

  const resources: ResourceItem[] = (resourcesRes.data ?? [])
    .filter((r) => !r.is_archived && activeSectionIds.has(r.section_id))
    .map((r) => {
      const sec = sectionMap.get(r.section_id);
      return {
        id: r.id,
        type: (sec?.slug as ResourceType) || "article",
        sectionId: r.section_id,
        sectionName: sec?.name_en ?? "Resource",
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
    setupCompleted: profileRes.setupCompleted,
    profile: profileRes.profile,
    avatarUrl: profileRes.avatarUrl,
    bannerUrl: profileRes.bannerUrl,
    batch,
    todayIST,
    phase,
    activities,
    resources,
    sections,
    stats,
    journeyMonths,
    preworkshopSummary: {
      title: "Pre-workshop Reflection",
      status: preItems.length > 0 && prePending === 0 ? "completed" : "pending",
      completedCount: preCompleted,
      totalCount: preItems.length,
      note:
        preItems.length === 0
          ? "No pre-workshop items have been assigned to your batch yet."
          : prePending === 0
          ? "All pre-workshop items are completed with reflections!"
          : `${preCompleted} of ${preItems.length} pre-workshop items completed. Unfinished items stay visible until you save a reflection.`,
      reflections: preReflections,
    },
    letter,
  };
}
