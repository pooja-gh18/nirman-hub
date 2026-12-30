import { Resend } from "resend";
import { getTodayIST } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";

export interface PendingReminderItem {
  title: string;
  sectionLabel: string;
  link: string | null;
  instructions?: string | null;
  phase: "preworkshop" | "plan";
}

export interface MeetingReminderItem {
  meetingId: string;
  monthNumber: number;
  title?: string | null;
  meetingDate: string; // YYYY-MM-DD
  meetingTime: string | null; // HH:MM
  meetingLink: string | null;
}

export interface ReminderRunSummary {
  todayIST: string;
  checkedUsers: number;
  usersWithPendingToday: number;
  usersWithMeetingsToday: number;
  emailsSent: number;
  errors: { email: string; error: string }[];
  details: {
    email: string;
    itemCount: number;
    meetingCount: number;
    status: "sent" | "skipped" | "failed";
  }[];
}

const SEND_DELAY_MS = 600; // Respect Resend rate limits (<= ~2 req/sec on free/starter tiers)

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type ResourceRow = {
  id: string;
  sectionId: string | null;
  title: string;
  link: string | null;
  instructions: string | null;
};

function unwrapResource(rel: unknown): ResourceRow | null {
  if (!rel) return null;
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (!obj || typeof obj !== "object") return null;
  const r = obj as {
    id?: string;
    section_id?: string | null;
    title?: string;
    link?: string | null;
    instructions?: string | null;
  };
  if (!r.id || !r.title) return null;
  return {
    id: r.id,
    sectionId: r.section_id ?? null,
    title: r.title,
    link: r.link ?? null,
    instructions: r.instructions ?? null,
  };
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatTimeIST(hhmm: string | null): string | null {
  if (!hhmm) return null;
  const [hStr, mStr] = hhmm.slice(0, 5).split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return `${hhmm} IST`;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix} IST`;
}

function buildReminderHtml(params: {
  name: string;
  todayIST: string;
  items: PendingReminderItem[];
  meetings: MeetingReminderItem[];
  appUrl: string;
  isTestSample?: boolean;
}): string {
  const { name, todayIST, items, meetings, appUrl, isTestSample } = params;
  const firstName = name.trim().split(/\s+/)[0] || "Nirman Youth";

  const meetingsHtml =
    meetings.length > 0
      ? `
      <div style="margin-bottom:18px;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#3F6B35;margin-bottom:8px;">
          Monthly Meeting${meetings.length === 1 ? "" : "s"} Today
        </div>
        ${meetings
          .map((m) => {
            const timeLabel = formatTimeIST(m.meetingTime);
            const meetingTitle = m.title?.trim() || `Month ${m.monthNumber} Meeting`;
            return `
          <div style="margin-bottom:10px;padding:12px 14px;background:#F6FBF3;border:1px solid #A8C686;border-radius:12px;">
            <div style="font-size:15px;font-weight:700;color:#3F6B35;">
              ${escapeHtml(meetingTitle)}
            </div>
            <div style="margin-top:3px;font-size:13px;color:#4F3522;">
              ${escapeHtml(m.meetingDate)}${timeLabel ? ` &bull; ${escapeHtml(timeLabel)}` : ""}
            </div>
            ${
              m.meetingLink
                ? `<div style="margin-top:8px;"><a href="${escapeHtml(m.meetingLink)}" style="display:inline-block;background:#3F6B35;color:#F7F2E8;text-decoration:none;font-size:12px;font-weight:700;padding:8px 14px;border-radius:8px;">Join meeting &rarr;</a></div>`
                : ""
            }
          </div>`;
          })
          .join("")}
      </div>`
      : "";

  const listHtml =
    items.length > 0
      ? `
      <ul style="list-style:none;padding:0;margin:0 0 20px;">
        ${items
          .map(
            (item) => `
          <li style="margin-bottom:10px;padding:12px 14px;background:#FFFDF8;border:1px solid #E2D6C3;border-radius:12px;">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#E8892B;">
              ${escapeHtml(item.sectionLabel)} &bull; ${item.phase === "preworkshop" ? "Pre-workshop" : "12-Month Plan"}
            </div>
            <div style="margin-top:4px;font-size:15px;font-weight:700;color:#6B4A32;">
              ${escapeHtml(item.title)}
            </div>
            ${
              item.instructions
                ? `<div style="margin-top:4px;font-size:12px;color:#6F5B49;">${escapeHtml(item.instructions)}</div>`
                : ""
            }
            ${
              item.link
                ? `<div style="margin-top:6px;"><a href="${escapeHtml(item.link)}" style="font-size:12px;color:#3F6B35;font-weight:600;">Open resource &rarr;</a></div>`
                : ""
            }
          </li>`
          )
          .join("")}
      </ul>`
      : "";

  const introText = isTestSample
    ? `This is a test reminder for <strong>${escapeHtml(todayIST)} (IST)</strong>. You had no activities scheduled for today, so here is a sample preview:`
    : meetings.length > 0 && items.length > 0
    ? `Here is your reminder for today (<strong>${escapeHtml(todayIST)} IST</strong>) — your monthly meeting and ${items.length} pending ${items.length === 1 ? "activity" : "activities"}:`
    : meetings.length > 0
    ? `Reminder: you have a NIRMAN monthly meeting today (<strong>${escapeHtml(todayIST)} IST</strong>):`
    : `Here ${items.length === 1 ? "is your pending activity" : `are your ${items.length} pending activities`} scheduled for today (<strong>${escapeHtml(todayIST)} IST</strong>):`;

  const ctaUrl =
    items.length > 0 ? `${appUrl}/calendar` : `${appUrl}/journey`;
  const ctaLabel =
    items.length > 0
      ? "Open Calendar &amp; Write Reflection"
      : "Open Journey &amp; Mark Attended";

  return `
  <div style="background:#F7F2E8;padding:24px 16px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#2F2318;">
    <div style="max-width:480px;margin:0 auto;background:#FFFDF8;border:1px solid #E2D6C3;border-radius:20px;padding:24px;">
      <div style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#3F6B35;">
        NIRMAN &bull; Youth for Purposeful Life
      </div>
      <h1 style="margin:8px 0 4px;font-size:20px;color:#6B4A32;">
        Namaste ${escapeHtml(firstName)},
      </h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#6F5B49;">
        ${introText}
      </p>
      ${meetingsHtml}
      ${listHtml}
      <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#3F6B35;color:#F7F2E8;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:12px;">
        ${ctaLabel}
      </a>
      <p style="margin:20px 0 0;font-size:11px;color:#8D6B52;">
        Rooted in reflection, empathy, and purposeful action.
      </p>
    </div>
  </div>`;
}

function buildReminderText(params: {
  name: string;
  todayIST: string;
  items: PendingReminderItem[];
  meetings: MeetingReminderItem[];
  appUrl: string;
}): string {
  const firstName = params.name.trim().split(/\s+/)[0] || "Nirman Youth";
  const parts: string[] = [`Namaste ${firstName},`, ""];

  if (params.meetings.length > 0) {
    parts.push(`Monthly Meeting${params.meetings.length === 1 ? "" : "s"} today (${params.todayIST} IST):`);
    for (const m of params.meetings) {
      const timeLabel = formatTimeIST(m.meetingTime);
      const meetingTitle = m.title?.trim() || `Month ${m.monthNumber} Meeting`;
      parts.push(
        `- ${meetingTitle} (${m.meetingDate}${timeLabel ? `, ${timeLabel}` : ""})${m.meetingLink ? ` — Join: ${m.meetingLink}` : ""}`
      );
    }
    parts.push("");
  }

  if (params.items.length > 0) {
    parts.push(`Your pending NIRMAN activities for today (${params.todayIST} IST):`);
    params.items.forEach((item, i) => {
      parts.push(
        `${i + 1}. [${item.sectionLabel.toUpperCase()}] ${item.title}${item.link ? ` (${item.link})` : ""}`
      );
    });
    parts.push("");
    parts.push(
      `Open your Calendar to complete with a reflection: ${params.appUrl}/calendar`
    );
  } else {
    parts.push(`Open your Journey to mark attendance: ${params.appUrl}/journey`);
  }

  return parts.join("\n");
}

export async function runDailyReminders(options?: {
  testEmail?: string | null;
  forceTest?: boolean;
}): Promise<ReminderRunSummary> {
  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    throw new Error("Missing RESEND_API_KEY environment variable.");
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL || "NIRMAN Hub <onboarding@resend.dev>";
  const appUrl =
    (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");

  const todayIST = getTodayIST();
  const supabase = createAdminClient();
  const resend = new Resend(resendApiKey);

  // 1. Load profiles, batches, sections, preworkshop_items, plan_items, custom activities, reflections, today's meetings & reminder logs in parallel
  const [profilesRes, batchesRes, sectionsRes, preRes, planRes, customRes, reflRes, meetingsRes, logsRes] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, email, full_name, batch_id, setup_completed")
        .eq("role", "youth")
        .eq("approval_status", "approved")
        .not("email", "is", null),
      supabase.from("batches").select("id, workshop1_date"),
      supabase.from("resource_sections").select("id, name_en"),
      supabase
        .from("preworkshop_items")
        .select("id, batch_id, resource_id, due_date, resources(id, section_id, title, link, instructions)"),
      supabase
        .from("plan_items")
        .select("id, user_id, resource_id, planned_date, resources(id, section_id, title, link, instructions)")
        .eq("planned_date", todayIST),
      supabase
        .from("custom_plan_activities")
        .select("id, user_id, title, planned_date, completed_at")
        .eq("planned_date", todayIST)
        .is("completed_at", null),
      supabase.from("reflections").select("user_id, resource_id"),
      supabase
        .from("monthly_meetings")
        .select("id, batch_id, month_number, title, meeting_date, meeting_time, meeting_link, is_cancelled")
        .eq("meeting_date", todayIST)
        .eq("is_cancelled", false),
      supabase
        .from("meeting_reminder_logs")
        .select("meeting_id, user_id")
        .eq("meeting_date", todayIST),
    ]);

  if (profilesRes.error) throw profilesRes.error;
  if (batchesRes.error) throw batchesRes.error;
  if (preRes.error) throw preRes.error;
  if (planRes.error) throw planRes.error;
  if (customRes.error) throw customRes.error;
  if (reflRes.error) throw reflRes.error;
  if (meetingsRes.error) throw meetingsRes.error;
  if (logsRes.error) throw logsRes.error;

  const sectionNameById = new Map<string, string>();
  for (const s of sectionsRes.data ?? []) {
    sectionNameById.set(s.id, s.name_en);
  }

  const batchW1Map = new Map<string, string>();
  for (const b of batchesRes.data ?? []) {
    batchW1Map.set(b.id, b.workshop1_date);
  }

  const completedByUser = new Map<string, Set<string>>();
  for (const r of reflRes.data ?? []) {
    let set = completedByUser.get(r.user_id);
    if (!set) {
      set = new Set<string>();
      completedByUser.set(r.user_id, set);
    }
    set.add(r.resource_id);
  }

  const preItemsTodayByBatch = new Map<string, { resource: ResourceRow }[]>();
  for (const row of preRes.data ?? []) {
    if (row.due_date !== todayIST) continue;
    const resource = unwrapResource(row.resources);
    if (!resource) continue;
    const list = preItemsTodayByBatch.get(row.batch_id) ?? [];
    list.push({ resource });
    preItemsTodayByBatch.set(row.batch_id, list);
  }

  const planItemsTodayByUser = new Map<string, { resource: ResourceRow }[]>();
  for (const row of planRes.data ?? []) {
    const resource = unwrapResource(row.resources);
    if (!resource) continue;
    const list = planItemsTodayByUser.get(row.user_id) ?? [];
    list.push({ resource });
    planItemsTodayByUser.set(row.user_id, list);
  }

  const customTodayByUser = new Map<string, { title: string }[]>();
  for (const row of customRes.data ?? []) {
    const list = customTodayByUser.get(row.user_id) ?? [];
    list.push({ title: row.title });
    customTodayByUser.set(row.user_id, list);
  }

  const meetingsTodayByBatch = new Map<string, MeetingReminderItem[]>();
  for (const m of meetingsRes.data ?? []) {
    if (!m.meeting_date) continue;
    const list = meetingsTodayByBatch.get(m.batch_id) ?? [];
    list.push({
      meetingId: m.id,
      monthNumber: m.month_number,
      title: m.title ?? null,
      meetingDate: m.meeting_date,
      meetingTime: m.meeting_time ? m.meeting_time.slice(0, 5) : null,
      meetingLink: m.meeting_link ?? null,
    });
    meetingsTodayByBatch.set(m.batch_id, list);
  }

  const alreadySentMeetingKeys = new Set<string>();
  for (const log of logsRes.data ?? []) {
    alreadySentMeetingKeys.add(`${log.meeting_id}:${log.user_id}`);
  }

  const normalizedTestEmail = options?.testEmail?.trim().toLowerCase() || null;

  const profiles = (profilesRes.data ?? []).filter((p) => {
    if (!p.email) return false;
    if (normalizedTestEmail) {
      return p.email.trim().toLowerCase() === normalizedTestEmail;
    }
    return Boolean(p.setup_completed);
  });

  const summary: ReminderRunSummary = {
    todayIST,
    checkedUsers: profiles.length,
    usersWithPendingToday: 0,
    usersWithMeetingsToday: 0,
    emailsSent: 0,
    errors: [],
    details: [],
  };

  let sentAttemptCount = 0;

  for (const profile of profiles) {
    const email = profile.email!.trim();
    const completedSet = completedByUser.get(profile.id) ?? new Set<string>();
    const pendingItems: PendingReminderItem[] = [];
    const seenResourceIds = new Set<string>();

    // Pre-workshop items due today
    if (profile.batch_id) {
      const preForBatch = preItemsTodayByBatch.get(profile.batch_id) ?? [];
      for (const { resource } of preForBatch) {
        if (completedSet.has(resource.id) || seenResourceIds.has(resource.id)) continue;
        seenResourceIds.add(resource.id);
        pendingItems.push({
          title: resource.title,
          sectionLabel: (resource.sectionId && sectionNameById.get(resource.sectionId)) || "Resource",
          link: resource.link,
          instructions: resource.instructions,
          phase: "preworkshop",
        });
      }
    }

    // 12-month plan items scheduled for today (only on/after workshop1_date)
    const w1Date = profile.batch_id ? batchW1Map.get(profile.batch_id) : undefined;
    if (w1Date && todayIST >= w1Date) {
      const planForUser = planItemsTodayByUser.get(profile.id) ?? [];
      for (const { resource } of planForUser) {
        if (completedSet.has(resource.id) || seenResourceIds.has(resource.id)) continue;
        seenResourceIds.add(resource.id);
        pendingItems.push({
          title: resource.title,
          sectionLabel: (resource.sectionId && sectionNameById.get(resource.sectionId)) || "Resource",
          link: resource.link,
          instructions: resource.instructions,
          phase: "plan",
        });
      }

      const customForUser = customTodayByUser.get(profile.id) ?? [];
      for (const c of customForUser) {
        pendingItems.push({
          title: c.title,
          sectionLabel: "My activity",
          link: null,
          phase: "plan",
        });
      }
    }

    // Monthly meetings today for this youth's batch that haven't been reminded yet
    const meetingsForUser: MeetingReminderItem[] = profile.batch_id
      ? (meetingsTodayByBatch.get(profile.batch_id) ?? []).filter(
          (m) => !alreadySentMeetingKeys.has(`${m.meetingId}:${profile.id}`)
        )
      : [];

    if (pendingItems.length > 0) {
      summary.usersWithPendingToday += 1;
    }
    if (meetingsForUser.length > 0) {
      summary.usersWithMeetingsToday += 1;
    }

    const useSampleForForceTest =
      Boolean(options?.forceTest && normalizedTestEmail) &&
      pendingItems.length === 0 &&
      meetingsForUser.length === 0;

    if (
      pendingItems.length === 0 &&
      meetingsForUser.length === 0 &&
      !useSampleForForceTest
    ) {
      summary.details.push({
        email,
        itemCount: 0,
        meetingCount: 0,
        status: "skipped",
      });
      continue;
    }

    const itemsToSend: PendingReminderItem[] = useSampleForForceTest
      ? [
          {
            title: "Sample Reminder: Nirman Booklet",
            sectionLabel: "Book",
            link: null,
            phase: "preworkshop",
          },
        ]
      : pendingItems;

    const subject = useSampleForForceTest
      ? `NIRMAN Test Reminder (${todayIST} IST)`
      : meetingsForUser.length > 0 && itemsToSend.length > 0
      ? `NIRMAN Reminder (${todayIST}): ${meetingsForUser[0].title?.trim() || `Month ${meetingsForUser[0].monthNumber} Meeting`} & ${itemsToSend.length} ${itemsToSend.length === 1 ? "activity" : "activities"}`
      : meetingsForUser.length > 0
      ? `NIRMAN Meeting Today (${todayIST} IST): ${meetingsForUser[0].title?.trim() || `Month ${meetingsForUser[0].monthNumber} Meeting`}`
      : `NIRMAN Reminder (${todayIST}): ${itemsToSend.length} pending ${itemsToSend.length === 1 ? "activity" : "activities"} today`;

    // Short delay between emails to stay within Resend's rate limit
    if (sentAttemptCount > 0) {
      await sleep(SEND_DELAY_MS);
    }
    sentAttemptCount += 1;

    try {
      const { error: sendError } = await resend.emails.send({
        from: fromEmail,
        to: email,
        subject,
        html: buildReminderHtml({
          name: profile.full_name || "Nirman Youth",
          todayIST,
          items: itemsToSend,
          meetings: meetingsForUser,
          appUrl,
          isTestSample: useSampleForForceTest,
        }),
        text: buildReminderText({
          name: profile.full_name || "Nirman Youth",
          todayIST,
          items: itemsToSend,
          meetings: meetingsForUser,
          appUrl,
        }),
      });

      if (sendError) {
        summary.errors.push({ email, error: sendError.message });
        summary.details.push({
          email,
          itemCount: itemsToSend.length,
          meetingCount: meetingsForUser.length,
          status: "failed",
        });
        continue;
      }

      // Record per-youth meeting reminder logs ONLY after a successful send
      if (meetingsForUser.length > 0) {
        await supabase.from("meeting_reminder_logs").upsert(
          meetingsForUser.map((m) => ({
            meeting_id: m.meetingId,
            user_id: profile.id,
            meeting_date: m.meetingDate,
          })),
          { onConflict: "meeting_id,user_id,meeting_date" }
        );
      }

      summary.emailsSent += 1;
      summary.details.push({
        email,
        itemCount: itemsToSend.length,
        meetingCount: meetingsForUser.length,
        status: "sent",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Send failed";
      summary.errors.push({ email, error: message });
      summary.details.push({
        email,
        itemCount: itemsToSend.length,
        meetingCount: meetingsForUser.length,
        status: "failed",
      });
    }
  }

  return summary;
}
