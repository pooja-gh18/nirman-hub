import type { JourneyPhase } from "@/types/nirman";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Returns today's date in India Standard Time (Asia/Kolkata) as YYYY-MM-DD.
 */
export function getTodayIST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Converts a timestamp (ISO string) into YYYY-MM-DD in IST.
 */
export function toDateKeyIST(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Determines the youth's journey phase from IST date and batch dates.
 */
export function computeJourneyPhase(
  todayIST: string,
  workshop1Date: string | null,
  workshop2Date: string | null
): JourneyPhase {
  if (!workshop1Date || todayIST < workshop1Date) {
    return "preworkshop";
  }
  if (workshop2Date && todayIST >= workshop2Date) {
    return "workshop2_reached";
  }
  return "active_plan";
}

/**
 * Maps a YYYY-MM-DD date onto journey month 1..12 relative to workshop1_date.
 */
export function getMonthNumberFromDates(
  targetDate: string,
  workshop1Date: string | null
): number {
  if (!workshop1Date) return 1;
  const [ty, tm] = targetDate.split("-").map(Number);
  const [wy, wm] = workshop1Date.split("-").map(Number);
  if ([ty, tm, wy, wm].some((n) => Number.isNaN(n))) return 1;
  const diffMonths = (ty - wy) * 12 + (tm - wm) + 1;
  return Math.min(12, Math.max(1, diffMonths));
}

/**
 * Formats label like "Dec 2026" for monthNumber (1..12) starting from workshop1_date.
 */
export function getMonthCalendarLabel(
  workshop1Date: string | null,
  monthNumber: number
): string {
  if (!workshop1Date) return `Month ${monthNumber}`;
  const [wy, wm] = workshop1Date.split("-").map(Number);
  if (Number.isNaN(wy) || Number.isNaN(wm)) return `Month ${monthNumber}`;
  const date = new Date(Date.UTC(wy, wm - 1 + (monthNumber - 1), 1));
  return `${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/**
 * Formats YYYY-MM-DD as "24 Dec 2026".
 */
export function formatLongDate(dateKey: string | null): string {
  if (!dateKey) return "TBD";
  const parts = dateKey.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateKey;
  const [y, m, d] = parts;
  if (m < 1 || m > 12) return dateKey;
  return `${d} ${SHORT_MONTHS[m - 1]} ${y}`;
}

/**
 * Returns the UTC epoch ms when attendance unlocks (30 minutes after start in IST),
 * or null if either date or time is missing.
 */
export function getMeetingAttendanceUnlockMs(
  meetingDate: string | null,
  meetingTime: string | null
): number | null {
  if (!meetingDate || !meetingTime) return null;
  const hhmm = meetingTime.slice(0, 5);
  const start = new Date(`${meetingDate}T${hhmm}:00+05:30`);
  if (Number.isNaN(start.getTime())) return null;
  return start.getTime() + 30 * 60 * 1000;
}

/**
 * Formats the unlock timestamp (e.g. "27 Dec 2026, 6:30 PM IST") for display.
 */
export function formatISTTimestamp(epochMs: number): string {
  const date = new Date(epochMs);
  const d = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return `${d} IST`;
}

/**
 * Resolves the meeting reflection question for the user's language, falling back to English.
 */
export function resolveLocalizedQuestion(
  q: { en?: string | null; hi?: string | null; mr?: string | null },
  lang: "en" | "hi" | "mr"
): string | null {
  const en = q.en?.trim() || null;
  const hi = q.hi?.trim() || null;
  const mr = q.mr?.trim() || null;
  if (lang === "hi") return hi || en || mr;
  if (lang === "mr") return mr || en || hi;
  return en || hi || mr;
}

export interface PlanMonthRange {
  monthNumber: number;
  label: string; // e.g. "Dec 2026"
  startDate: string; // YYYY-MM-DD (for Month 1, clamped to >= workshop1Date)
  endDate: string; // YYYY-MM-DD
}

/**
 * Returns the exact YYYY-MM-DD bounds for Journey plan Month N (1..12).
 * For Month 1, dates before workshop1Date are excluded.
 */
export function getPlanMonthRange(
  workshop1Date: string | null,
  monthNumber: number
): PlanMonthRange | null {
  if (!workshop1Date || monthNumber < 1 || monthNumber > 12) return null;
  const [wy, wm] = workshop1Date.split("-").map(Number);
  if (Number.isNaN(wy) || Number.isNaN(wm)) return null;

  const startUtc = new Date(Date.UTC(wy, wm - 1 + (monthNumber - 1), 1));
  const endUtc = new Date(Date.UTC(wy, wm - 1 + monthNumber, 0));

  const pad = (n: number) => String(n).padStart(2, "0");
  const fmtIso = (d: Date) =>
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

  const monthStart = fmtIso(startUtc);
  const monthEnd = fmtIso(endUtc);
  const startDate =
    monthNumber === 1 && workshop1Date > monthStart ? workshop1Date : monthStart;

  return {
    monthNumber,
    label: `${SHORT_MONTHS[startUtc.getUTCMonth()]} ${startUtc.getUTCFullYear()}`,
    startDate,
    endDate: monthEnd,
  };
}

/**
 * Returns the ongoing plan month (1..12) based on todayIST and workshop1Date,
 * `null` before workshop1Date, or `13` once Month 12 has finished.
 */
export function getOngoingPlanMonth(
  todayIST: string,
  workshop1Date: string | null
): number | null {
  if (!workshop1Date || todayIST < workshop1Date) return null;
  const [ty, tm] = todayIST.split("-").map(Number);
  const [wy, wm] = workshop1Date.split("-").map(Number);
  if ([ty, tm, wy, wm].some((n) => Number.isNaN(n))) return null;
  const diffMonths = (ty - wy) * 12 + (tm - wm) + 1;
  if (diffMonths < 1) return 1;
  if (diffMonths > 12) return 13;
  return diffMonths;
}

/**
 * Returns the YYYY-MM-DD unlock date for Letter to Self: exactly 6 months after
 * workshop1_date, matching Postgres `(workshop1_date + interval '6 months')::date`
 * clamping behavior (e.g. Aug 31 -> Feb 28/29).
 */
export function getLetterUnlockDate(
  workshop1Date: string | null
): string | null {
  if (!workshop1Date) return null;
  const parts = workshop1Date.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const target = new Date(Date.UTC(y, m - 1 + 6, 1));
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth();
  const lastDay = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(d, lastDay);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${targetYear}-${pad(targetMonth + 1)}-${pad(clampedDay)}`;
}
