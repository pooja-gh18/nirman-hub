export type ResourceType = "book" | "movie" | "article" | "video";

export type LanguageCode = "en" | "hi" | "mr";

export type ActivityStatus = "completed" | "pending";

export type JourneyPhase = "preworkshop" | "active_plan" | "workshop2_reached";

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

export interface ResourceItem {
  id: string;
  type: ResourceType;
  title: string;
  link: string | null;
}

export interface ActivityItem {
  id: string;
  resourceId: string;
  type: ResourceType;
  title: string;
  link: string | null;
  phase: "preworkshop" | "plan";
  planItemId?: string;
  preworkshopItemId?: string;
  scheduledDate: string | null; // YYYY-MM-DD or null ("Schedule")
  status: ActivityStatus;
  points: number;
  monthNumber?: number; // 1-12 for post-1.0 journey months
  reflection?: {
    id: string;
    submittedAt: string; // YYYY-MM-DD
    note: string;
  };
}

export interface JourneyReflectionEntry {
  id: string;
  title: string;
  type: ResourceType;
  note: string;
  submittedAt: string;
  points: number;
}

export interface JourneyMonth {
  monthNumber: number; // 1..12
  label: string; // e.g., "Month 1"
  calendarLabel: string; // e.g., "Dec 2026"
  status: "completed" | "current" | "upcoming";
  reflectionTitle: string;
  reflectionPrompt: string;
  reflectionNote?: string;
  reflections?: JourneyReflectionEntry[];
  completedCount: number;
  totalCount: number;
}

export interface LetterState {
  status: "locked_before_w1" | "can_write" | "sealed_until_w2" | "unlocked";
  workshop1Date: string | null;
  workshop2Date: string | null;
  content: string | null;
  writtenAt: string | null;
}

export interface HomeStats {
  points: number;
  booksCompleted: number;
  moviesCompleted: number;
  articlesCompleted: number;
  videosCompleted: number;
  totalCompleted: number;
  totalPlanned: number;
  pendingPreworkshopCount: number;
}
