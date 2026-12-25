import { Resend } from "resend";
import { getTodayIST } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ResourceType } from "@/types/nirman";

export interface PendingReminderItem {
  title: string;
  type: ResourceType;
  link: string | null;
  phase: "preworkshop" | "plan";
}

export interface ReminderRunSummary {
  todayIST: string;
  checkedUsers: number;
  usersWithPendingToday: number;
  emailsSent: number;
  errors: { email: string; error: string }[];
  details: { email: string; itemCount: number; status: "sent" | "skipped" | "failed" }[];
}

type ResourceRow = {
  id: string;
  type: ResourceType;
  title: string;
  link: string | null;
};

function unwrapResource(rel: unknown): ResourceRow | null {
  if (!rel) return null;
  const obj = Array.isArray(rel) ? rel[0] : rel;
  if (!obj || typeof obj !== "object") return null;
  const r = obj as Partial<ResourceRow>;
  if (!r.id || !r.type || !r.title) return null;
  return {
    id: r.id,
    type: r.type,
    title: r.title,
    link: r.link ?? null,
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

function buildReminderHtml(params: {
  name: string;
  todayIST: string;
  items: PendingReminderItem[];
  appUrl: string;
  isTestSample?: boolean;
}): string {
  const { name, todayIST, items, appUrl, isTestSample } = params;
  const firstName = name.trim().split(/\s+/)[0] || "Nirman Youth";

  const listHtml = items
    .map(
      (item) => `
      <li style="margin-bottom:10px;padding:12px 14px;background:#FFFDF8;border:1px solid #E2D6C3;border-radius:12px;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#E8892B;">
          ${escapeHtml(item.type)} &bull; ${item.phase === "preworkshop" ? "Pre-workshop" : "12-Month Plan"}
        </div>
        <div style="margin-top:4px;font-size:15px;font-weight:700;color:#6B4A32;">
          ${escapeHtml(item.title)}
        </div>
        ${
          item.link
            ? `<div style="margin-top:6px;"><a href="${escapeHtml(item.link)}" style="font-size:12px;color:#3F6B35;font-weight:600;">Open resource &rarr;</a></div>`
            : ""
        }
      </li>`
    )
    .join("");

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
        ${
          isTestSample
            ? `This is a test reminder for <strong>${escapeHtml(todayIST)} (IST)</strong>. You had no activities scheduled for today, so here is a sample preview:`
            : `Here ${items.length === 1 ? "is your pending activity" : `are your ${items.length} pending activities`} scheduled for today (<strong>${escapeHtml(todayIST)} IST</strong>):`
        }
      </p>
      <ul style="list-style:none;padding:0;margin:0 0 20px;">
        ${listHtml}
      </ul>
      <a href="${escapeHtml(appUrl)}/calendar" style="display:inline-block;background:#3F6B35;color:#F7F2E8;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:12px;">
        Open Calendar &amp; Write Reflection (+10 pts)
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
  appUrl: string;
}): string {
  const firstName = params.name.trim().split(/\s+/)[0] || "Nirman Youth";
  const lines = params.items.map(
    (item, i) => `${i + 1}. [${item.type.toUpperCase()}] ${item.title}${item.link ? ` (${item.link})` : ""}`
  );
  return [
    `Namaste ${firstName},`,
    "",
    `Your pending NIRMAN activities for today (${params.todayIST} IST):`,
    ...lines,
    "",
    `Open your Calendar to complete with a reflection (+10 pts): ${params.appUrl}/calendar`,
  ].join("\n");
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

  // 1. Load profiles, batches, preworkshop_items, plan_items, and reflections in parallel
  const [profilesRes, batchesRes, preRes, planRes, reflRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, batch_id, setup_completed")
      .not("email", "is", null),
    supabase.from("batches").select("id, workshop1_date"),
    supabase
      .from("preworkshop_items")
      .select("id, batch_id, resource_id, due_date, resources(id, type, title, link)"),
    supabase
      .from("plan_items")
      .select("id, user_id, resource_id, planned_date, resources(id, type, title, link)")
      .eq("planned_date", todayIST),
    supabase.from("reflections").select("user_id, resource_id"),
  ]);

  if (profilesRes.error) throw profilesRes.error;
  if (batchesRes.error) throw batchesRes.error;
  if (preRes.error) throw preRes.error;
  if (planRes.error) throw planRes.error;
  if (reflRes.error) throw reflRes.error;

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
    emailsSent: 0,
    errors: [],
    details: [],
  };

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
          type: resource.type,
          link: resource.link,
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
          type: resource.type,
          link: resource.link,
          phase: "plan",
        });
      }
    }

    if (pendingItems.length > 0) {
      summary.usersWithPendingToday += 1;
    }

    const useSampleForForceTest =
      Boolean(options?.forceTest && normalizedTestEmail) &&
      pendingItems.length === 0;

    if (pendingItems.length === 0 && !useSampleForForceTest) {
      summary.details.push({ email, itemCount: 0, status: "skipped" });
      continue;
    }

    const itemsToSend: PendingReminderItem[] = useSampleForForceTest
      ? [
          {
            title: "Sample Reminder: Nirman Booklet",
            type: "book",
            link: null,
            phase: "preworkshop",
          },
        ]
      : pendingItems;

    const subject = useSampleForForceTest
      ? `NIRMAN Test Reminder (${todayIST} IST)`
      : `NIRMAN Reminder (${todayIST}): ${itemsToSend.length} pending ${
          itemsToSend.length === 1 ? "activity" : "activities"
        } today`;

    const { error: sendError } = await resend.emails.send({
      from: fromEmail,
      to: email,
      subject,
      html: buildReminderHtml({
        name: profile.full_name || "Nirman Youth",
        todayIST,
        items: itemsToSend,
        appUrl,
        isTestSample: useSampleForForceTest,
      }),
      text: buildReminderText({
        name: profile.full_name || "Nirman Youth",
        todayIST,
        items: itemsToSend,
        appUrl,
      }),
    });

    if (sendError) {
      summary.errors.push({ email, error: sendError.message });
      summary.details.push({
        email,
        itemCount: itemsToSend.length,
        status: "failed",
      });
    } else {
      summary.emailsSent += 1;
      summary.details.push({
        email,
        itemCount: itemsToSend.length,
        status: "sent",
      });
    }
  }

  return summary;
}
