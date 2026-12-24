export type ResourceType = "book" | "movie" | "article";

export type LanguageCode = "en" | "hi" | "mr";

export type ActivityStatus = "completed" | "pending";

export interface Batch {
  id: string;
  name: string;
  workshop1Date: string; // YYYY-MM-DD
  workshop2Date: string; // YYYY-MM-DD
}

export interface YouthProfile {
  id: string;
  name: string;
  subtitle: string;
  email: string;
  phone: string;
  batchId: string;
  batchName: string;
  language: LanguageCode;
  role: "youth" | "admin";
  avatarInitials: string;
}

export interface ActivityItem {
  id: string;
  type: ResourceType;
  title: string;
  phase: "preworkshop" | "plan";
  scheduledDate: string | null; // YYYY-MM-DD or null ("Schedule")
  status: ActivityStatus;
  points: number;
  monthNumber?: number; // 1-12 for post-1.0 journey months
  reflection?: {
    submittedAt: string;
    note: string;
  };
}

export interface JourneyMonth {
  monthNumber: number; // 1..12
  label: string; // e.g., "Month 1"
  calendarLabel: string; // e.g., "Feb 2026"
  status: "completed" | "current" | "upcoming";
  reflectionTitle: string;
  reflectionPrompt: string;
  reflectionNote?: string;
  completedCount: number;
  totalCount: number;
}

export interface HomeStats {
  points: number;
  booksCompleted: number;
  moviesCompleted: number;
  articlesCompleted: number;
  totalCompleted: number;
  totalPlanned: number;
}
