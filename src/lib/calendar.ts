export interface CalendarCell {
  dateKey: string; // YYYY-MM-DD
  day: number;
  inCurrentMonth: boolean;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const SHORT_MONTH_NAMES = [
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

export function formatMonthYear(year: number, monthIndex: number): string {
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}

export function formatShortDate(dateKey: string): string {
  const parts = dateKey.split("-");
  if (parts.length !== 3) return dateKey;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (Number.isNaN(monthIdx) || Number.isNaN(day) || monthIdx < 0 || monthIdx > 11) {
    return dateKey;
  }
  return `${day} ${SHORT_MONTH_NAMES[monthIdx]}`;
}

export function toDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

export function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDayOfMonth = new Date(year, monthIndex, 1);
  const startWeekday = firstDayOfMonth.getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, monthIndex, 0).getDate();

  const cells: CalendarCell[] = [];

  for (let i = startWeekday - 1; i >= 0; i--) {
    const prevDate = new Date(year, monthIndex - 1, daysInPrevMonth - i);
    cells.push({
      dateKey: toDateKey(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate()),
      day: prevDate.getDate(),
      inCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      dateKey: toDateKey(year, monthIndex, day),
      day,
      inCurrentMonth: true,
    });
  }

  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const trailingCount = 7 - remainder;
    for (let day = 1; day <= trailingCount; day++) {
      const nextDate = new Date(year, monthIndex + 1, day);
      cells.push({
        dateKey: toDateKey(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()),
        day: nextDate.getDate(),
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

export const TODAY_KEY_DEFAULT = "2026-12-24";
