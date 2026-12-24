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
