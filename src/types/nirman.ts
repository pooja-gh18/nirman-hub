export type ResourceType = "book" | "movie" | "article" | "video";

export type SectionIconKey =
  | "book"
  | "movie"
  | "article"
  | "video"
  | "question"
  | "action"
  | "compass"
  | "heart"
  | "leaf"
  | "lightbulb"
  | "users"
  | "sparkles";

export type ResourceContentType = "action" | "question" | "link";

export interface ResourceSection {
  id: string;
  slug: string;
  nameEn: string;
  nameHi: string | null;
  nameMr: string | null;
  icon: SectionIconKey;
  sortOrder: number;
  isActive: boolean;
}

export interface SectionCountStat {
  sectionId: string;
  nameEn: string;
  nameHi: string | null;
  nameMr: string | null;
  icon: SectionIconKey;
  count: number;
}

export type LanguageCode = "en" | "hi" | "mr";
export type ApprovalStatus = "pending" | "approved" | "rejected";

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
  firstName?: string;
  lastName?: string;
  subtitle: string;
  email: string;
  phone: string;
  batchId: string;
  batchName: string;
  language: LanguageCode;
  role: "youth" | "admin";
  approvalStatus?: ApprovalStatus;
  purpose?: string | null;
  avatarInitials: string;
}

export interface ResourceItem {
  id: string;
  type: ResourceType;
  sectionId?: string;
  sectionName?: string;
  sectionIcon?: SectionIconKey;
  contentType?: ResourceContentType;
  instructions?: string | null;
  isArchived?: boolean;
  isUsed?: boolean;
  title: string;
  link: string | null;
}

export interface ActivityItem {
  id: string;
  resourceId: string;
  type: ResourceType;
  sectionId?: string;
  sectionName?: string;
  sectionIcon?: SectionIconKey;
  contentType?: ResourceContentType;
  instructions?: string | null;
  title: string;
  link: string | null;
  phase: "preworkshop" | "plan";
  planItemId?: string;
  preworkshopItemId?: string;
  isCustom?: boolean;
  customActivityId?: string;
  details?: string | null;
  scheduledDate: string | null; // YYYY-MM-DD or null ("Schedule")
  status: ActivityStatus;
  monthNumber?: number; // 1-12 for post-1.0 journey months
  reflection?: {
    id: string;
    submittedAt: string; // YYYY-MM-DD
    note: string;
    questionSnapshot?: string | null;
  };
}

export interface JourneyReflectionEntry {
  id: string;
  title: string;
  type: ResourceType;
  sectionName?: string;
  questionSnapshot?: string | null;
  note: string;
  submittedAt: string;
}

export interface MonthlyMeeting {
  id: string;
  monthNumber: number; // 1..12
  title: string;
  meetingDate: string | null; // YYYY-MM-DD (IST)
  meetingTime: string | null; // HH:MM (IST)
  meetingLink: string | null; // https://...
  reflectionQuestionEn: string | null;
  reflectionQuestionHi: string | null;
  reflectionQuestionMr: string | null;
  isCancelled?: boolean;
  cancelledAt?: string | null;
  attended: boolean;
  attendedAt: string | null;
  reflection: {
    id: string;
    questionSnapshot: string;
    content: string;
    updatedAt: string;
  } | null;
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
  meeting?: MonthlyMeeting | null;
  meetings?: MonthlyMeeting[];
}

export interface LetterState {
  status: "locked_before_w1" | "can_write" | "sealed_until_w2" | "unlocked";
  workshop1Date: string | null;
  workshop2Date: string | null;
  unlockDate: string | null;
  content: string | null;
  writtenAt: string | null;
}

export interface HomeStats {
  booksCompleted: number;
  moviesCompleted: number;
  articlesCompleted: number;
  videosCompleted: number;
  totalCompleted: number;
  totalPlanned: number;
  pendingPreworkshopCount: number;
  sectionCounts?: SectionCountStat[];
}

export interface AdminBatchSummary {
  batchId: string;
  batchName: string;
  workshop1Date: string;
  workshop2Date: string;
  youthCount: number;
  totalCompletions: number;
  booksCount: number;
  moviesCount: number;
  articlesCount: number;
  videosCount: number;
  customCount?: number;
  sectionCounts?: Record<string, number>;
}

export interface AdminPreworkshopItem {
  id: string;
  batchId: string;
  resourceId: string;
  type: ResourceType;
  sectionId?: string;
  sectionName?: string;
  sectionIcon?: SectionIconKey;
  contentType?: ResourceContentType;
  title: string;
  link: string | null;
  dueDate: string | null;
  sortOrder: number;
}

export interface AdminYouthProgress {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  language: LanguageCode;
  setupCompleted: boolean;
  plannedCount: number;
  completedCount: number;
  booksCount: number;
  moviesCount: number;
  articlesCount: number;
  videosCount: number;
  customCount?: number;
  sectionCounts?: Record<string, number>;
  hasWrittenLetter: boolean;
}

export interface BatchPhotoItem {
  id: string;
  batchId: string;
  userId: string;
  uploaderName: string;
  storagePath: string;
  signedUrl: string;
  caption: string | null;
  fileSize: number;
  createdAt: string;
  canDelete: boolean;
}

export interface BatchmateProfile {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  initials: string;
  purpose?: string | null;
}

export interface CommunityGroupSummary {
  id: string;
  name: string;
  batchId: string;
  createdBy: string;
  isCreator: boolean;
  memberCount: number;
  createdAt: string;
}

export interface CommunityMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl: string | null;
  senderInitials: string;
  content: string;
  createdAt: string;
  editedAt?: string | null;
  isOwn: boolean;
}

export interface AdminReportedMessage {
  reportId: string;
  messageId: string | null;
  groupName: string;
  messageContent: string;
  senderName: string;
  reporterName: string;
  reason: string;
  status: string;
  reportedAt: string;
}

export interface ReflectionReply {
  id: string;
  replyText: string;
  createdAt: string;
}

export type NotificationType =
  | "resource_added"
  | "announcement"
  | "reflection_reply"
  | "meeting_scheduled"
  | "meeting_cancelled"
  | "meeting_updated";

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  resourceCount: number;
  reflectionKind: "activity" | "meeting" | "custom" | null;
  reflectionId: string | null;
  replyId: string | null;
  meetingId?: string | null;
  meetingDate?: string | null;
  meetingTime?: string | null;
  meetingLink?: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface ReflectionWithRepliesPreview {
  kind: "activity" | "meeting" | "custom";
  reflectionId: string;
  title: string;
  question: string | null;
  content: string;
  dateKey: string;
  replies: ReflectionReply[];
}

export interface AdminYouthReflection {
  reflectionId: string;
  kind: "activity" | "meeting" | "custom";
  resourceTitle: string;
  resourceType: ResourceType | "meeting" | "custom" | string;
  sectionName?: string;
  contentType?: ResourceContentType;
  question: string | null;
  content: string;
  completedAt: string;
  replies?: ReflectionReply[];
}

export interface MyReflectionItem {
  id: string;
  kind: "activity" | "meeting" | "custom";
  title: string;
  typeLabel: ResourceType | "meeting" | "custom" | string;
  sectionName?: string;
  sectionIcon?: SectionIconKey;
  question: string | null;
  content: string;
  dateKey: string; // YYYY-MM-DD IST
  timestamp: string; // ISO for sorting
  replies?: ReflectionReply[];
}

export interface AdminMeetingAttendee {
  userId: string;
  fullName: string;
  attendedAt: string;
}

export interface AdminMonthlyMeeting {
  meetingId: string;
  monthNumber: number;
  title: string;
  meetingDate: string | null;
  meetingTime: string | null; // HH:MM
  meetingLink: string | null;
  reflectionQuestionEn: string | null;
  reflectionQuestionHi: string | null;
  reflectionQuestionMr: string | null;
  isCancelled: boolean;
  cancelledAt: string | null;
  attendeeCount: number;
  reflectionCount: number;
  attendees: AdminMeetingAttendee[];
  createdAt?: string;
}

export interface AdminApprovalRequest {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  batchName: string;
  approvalStatus: "pending" | "rejected";
  requestedAt: string;
  reviewedAt: string | null;
}
