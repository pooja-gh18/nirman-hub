"use client";

import Image from "next/image";
import Link from "next/link";
import { DesertRoseAvatar } from "@/components/DesertRoseAvatar";
import { NotificationsBell } from "@/components/NotificationsBell";
import {
  ResourceSectionIcon,
  getLocalizedSectionName,
} from "@/components/ResourceSectionIcon";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  CommunityIcon,
  LeafSprig,
  LockIcon,
  SparkLeafIcon,
} from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import { formatShortDate } from "@/lib/calendar";
import { fmt } from "@/lib/i18n";
import type {
  ActivityItem,
  HomeStats,
  JourneyPhase,
  LetterState,
  YouthProfile,
} from "@/types/nirman";

interface HomeViewProps {
  profile: YouthProfile;
  stats: HomeStats;
  nextActivity: ActivityItem | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  isDemoData?: boolean;
  phase?: JourneyPhase;
  letter?: LetterState;
  hasLogoImage?: boolean;
  unreadNotificationsCount?: number;
}

export function HomeView({
  profile,
  stats,
  nextActivity,
  avatarUrl,
  bannerUrl,
  isDemoData = false,
  phase = "active_plan",
  letter,
  unreadNotificationsCount = 0,
}: HomeViewProps) {
  const { language, t } = useLanguage();
  const hasStarted = stats.totalCompleted > 0;
  const ctaLabel = hasStarted ? t.home.continueLearning : t.home.startLearning;
  const progressPct =
    stats.totalPlanned > 0
      ? Math.min(100, Math.round((stats.totalCompleted / stats.totalPlanned) * 100))
      : 0;

  return (
    <div className="flex flex-col">
      {/* Full-width campus or custom banner */}
      <div className="relative h-48 md:h-56 lg:h-64 w-full overflow-hidden bg-mud">
        {bannerUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={bannerUrl}
            alt={profile.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <Image
            src="/home-banner.jpeg"
            alt={t.common.brand}
            fill
            priority
            sizes="100vw"
            className="object-cover object-[50%_52%]"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-mud-dark/70 via-mud-dark/15 to-black/25" />

        <div className="absolute top-3 right-3.5 lg:top-5 lg:right-8 flex items-center gap-2 z-10">
          <NotificationsBell
            initialUnreadCount={unreadNotificationsCount}
            isDemoData={isDemoData}
          />
          <Link
            href="/community"
            aria-label={t.nav.community}
            title={t.nav.communityComingSoon}
            className="tap-scale lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-full bg-cream/90 backdrop-blur-sm text-mud shadow-sm border border-line/70 hover:bg-leaf-pale"
          >
            <CommunityIcon className="h-5 w-5" />
          </Link>
        </div>
      </div>

      {/* Main Home Content Container */}
      <div className="w-full px-4 md:px-6 lg:px-8 -mt-12 lg:-mt-14 relative z-10 space-y-4 lg:space-y-6 pb-4">
        {/* Overlapping profile identity card */}
        <div className="rounded-3xl bg-card border border-line shadow-[0_6px_22px_rgba(107,74,50,0.08)] p-4 lg:p-5 flex flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <DesertRoseAvatar
              avatarUrl={avatarUrl}
              initials={profile.avatarInitials}
              alt={profile.name}
              size="lg"
            />

            <div className="min-w-0 flex-1 space-y-1.5">
              <h1 className="font-serif text-[21px] lg:text-2xl font-bold text-mud leading-snug truncate">
                {profile.name}
              </h1>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <p className="text-xs lg:text-sm font-medium text-leaf">
                  {t.common.youthSubtitle}
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-pale px-2.5 py-0.5 text-[11px] font-semibold text-leaf-dark">
                  <span className="h-1.5 w-1.5 rounded-full bg-leaf shrink-0" />
                  {profile.batchName}
                </span>
              </div>

              {profile.purpose ? (
                <div className="mt-1 inline-block max-w-full rounded-xl bg-leaf-pale/65 border border-leaf-light/60 px-3 py-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-leaf-dark leading-none">
                    {t.home.myPurpose}
                  </p>
                  <p className="mt-1 text-xs lg:text-sm font-normal text-ink leading-snug break-words">
                    {profile.purpose}
                  </p>
                </div>
              ) : (
                <Link
                  href="/settings"
                  className="inline-block text-xs font-semibold text-leaf hover:underline pt-0.5"
                >
                  {t.home.addYourPurpose}
                </Link>
              )}
            </div>
          </div>

          <Link
            href="/calendar"
            className="hidden lg:inline-flex tap-scale shrink-0 items-center gap-2.5 rounded-2xl bg-leaf hover:bg-leaf-dark text-cream px-6 py-3.5 shadow-[0_8px_20px_rgba(63,107,53,0.28)]"
          >
            <SparkLeafIcon className="h-5 w-5 text-leaf-light" />
            <span className="text-sm font-bold tracking-wide">{ctaLabel}</span>
            <ArrowRightIcon className="h-4.5 w-4.5" />
          </Link>
        </div>

        {/* Progress Section — row layout on laptop */}
        <section className="relative overflow-hidden rounded-3xl bg-card border border-line shadow-[0_6px_22px_rgba(107,74,50,0.06)] p-5 lg:p-6">
          <LeafSprig className="pointer-events-none absolute -top-1 -right-2 w-20 h-10 text-leaf-light opacity-60" />

          <div className="flex items-end justify-between gap-2 relative">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-mud-soft">
                {t.home.progressEyebrow}
              </p>
              <h2 className="font-serif text-lg lg:text-xl font-semibold text-mud mt-0.5">
                {t.home.progressTitle}
              </h2>
            </div>
            {isDemoData ? (
              <span className="rounded-full bg-pending-soft text-pending px-2.5 py-0.5 text-[11px] font-bold">
                {t.common.demoData}
              </span>
            ) : (
              <span className="rounded-full bg-leaf-pale text-leaf-dark px-2.5 py-0.5 text-[11px] font-bold">
                {phase === "preworkshop"
                  ? t.home.phasePreworkshop
                  : t.home.phasePlan}
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 lg:flex lg:flex-col gap-3 lg:gap-4 items-stretch">
            {/* Activities completed summary card */}
            <div className="rounded-2xl bg-gradient-to-r from-leaf to-leaf-dark p-4 lg:px-6 lg:py-4 lg:min-h-[92px] text-cream flex flex-col lg:flex-row lg:items-center justify-between lg:gap-8">
              <div className="flex items-center justify-between gap-3 lg:shrink-0">
                <div className="flex items-center gap-3 lg:gap-3.5">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cream/18 ring-1 ring-cream/25">
                    <CheckIcon className="h-6 w-6 text-leaf-light" />
                  </span>
                  <div>
                    <p className="text-xs font-medium text-leaf-pale">
                      {t.home.activitiesCompleted}
                    </p>
                    <p className="text-2xl font-bold leading-none mt-1">
                      {stats.totalCompleted}
                    </p>
                  </div>
                </div>
                <div className="text-right lg:hidden">
                  <p className="text-[11px] font-medium text-leaf-pale">
                    {t.home.completed}
                  </p>
                  <p className="text-sm font-bold mt-0.5">
                    {fmt(t.home.doneCount, {
                      done: stats.totalCompleted,
                      total: stats.totalPlanned,
                    })}
                  </p>
                </div>
              </div>

              {/* Middle progress bar (laptop only) */}
              <div className="hidden lg:flex lg:flex-1 items-center">
                <div
                  className="h-2.5 w-full rounded-full bg-cream/20 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-leaf-light transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Right count (laptop only) */}
              <p className="hidden lg:block shrink-0 text-sm font-bold text-cream whitespace-nowrap">
                {fmt(t.home.doneCount, {
                  done: stats.totalCompleted,
                  total: stats.totalPlanned,
                })}
              </p>
            </div>

            {/* Dynamic section count cards (driven by admin-managed resource_sections) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2.5 md:gap-3 lg:gap-3.5">
              {stats.sectionCounts && stats.sectionCounts.length > 0
                ? stats.sectionCounts.map((sec) => (
                    <div
                      key={sec.sectionId}
                      className="rounded-2xl bg-cream border border-line/80 p-3 lg:px-4 lg:py-3 lg:min-h-[100px] text-center flex flex-col justify-center"
                    >
                      <span className="mx-auto inline-flex h-8 w-8 items-center justify-center rounded-xl bg-leaf-pale text-leaf-dark">
                        <ResourceSectionIcon
                          icon={sec.icon}
                          className="h-4 w-4"
                        />
                      </span>
                      <p className="mt-2 lg:mt-1.5 text-xl font-bold text-mud leading-none">
                        {sec.count}
                      </p>
                      <p className="mt-1 text-[11px] lg:text-xs font-medium text-ink-muted truncate">
                        {getLocalizedSectionName(sec, language)}
                      </p>
                    </div>
                  ))
                : null}
            </div>
          </div>

          <div className="mt-3 lg:hidden">
            <div className="h-2 w-full rounded-full bg-cream-dark overflow-hidden">
              <div
                className="h-full rounded-full bg-leaf transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {stats.videosCompleted > 0 && (
            <p className="mt-2.5 text-center lg:text-left text-[11px] font-medium text-ink-muted">
              {fmt(t.home.extraVideos, {
                count: stats.videosCompleted,
                label:
                  stats.videosCompleted === 1
                    ? t.home.videoSingular
                    : t.home.videoPlural,
              })}
            </p>
          )}
        </section>

        {/* Primary CTA on phone/tablet */}
        <div className="lg:hidden space-y-2.5">
          <Link
            href="/calendar"
            className="tap-scale w-full flex items-center justify-between rounded-2xl bg-leaf hover:bg-leaf-dark text-cream px-5 py-4 shadow-[0_8px_20px_rgba(63,107,53,0.28)]"
          >
            <span className="flex items-center gap-2.5">
              <SparkLeafIcon className="h-5 w-5 text-leaf-light" />
              <span className="text-base font-bold tracking-wide">{ctaLabel}</span>
            </span>
            <ArrowRightIcon className="h-5 w-5" />
          </Link>
          <Link
            href="/reflections"
            className="tap-scale w-full flex items-center justify-between rounded-2xl bg-card border border-line hover:border-leaf-light text-mud px-5 py-3 shadow-xs"
          >
            <span className="text-sm font-bold">{t.home.myReflections}</span>
            <ArrowRightIcon className="h-4 w-4 text-leaf" />
          </Link>
        </div>

        {/* Lower cards: 2 columns on tablet & laptop */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link
            href="/reflections"
            className="hidden lg:flex tap-scale items-center justify-between gap-3 rounded-2xl bg-card border border-line hover:border-leaf-light px-4 py-3.5 text-mud"
          >
            <span className="text-sm font-bold">{t.home.myReflections}</span>
            <ArrowRightIcon className="h-4 w-4 text-leaf shrink-0" />
          </Link>
          {letter?.status === "can_write" && (
            <Link
              href="/journey"
              className="tap-scale flex items-center justify-between gap-3 rounded-2xl bg-pending-soft border border-pending/40 px-4 py-3.5 text-mud"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <LockIcon className="h-4.5 w-4.5 text-pending shrink-0" />
                <span className="text-xs md:text-sm font-bold truncate">
                  {t.home.letterPrompt}
                </span>
              </span>
              <ArrowRightIcon className="h-4 w-4 text-pending shrink-0" />
            </Link>
          )}

          {nextActivity && (
            <Link
              href="/calendar"
              className="tap-scale block rounded-2xl bg-card border border-line p-4 hover:border-leaf-light"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-pending">
                  <span className="h-2 w-2 rounded-full bg-pending" />
                  {t.home.upNext}
                </span>
                {nextActivity.scheduledDate && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-pending-soft px-2.5 py-0.5 text-[11px] font-semibold text-pending">
                    <CalendarIcon className="h-3 w-3" />
                    {formatShortDate(nextActivity.scheduledDate)}
                  </span>
                )}
              </div>
              <p className="mt-2 font-serif text-[15px] font-semibold text-mud">
                {nextActivity.title}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {nextActivity.sectionName ?? t.common.resourceTypes[nextActivity.type]} •{" "}
                {t.home.reflectionToComplete}
              </p>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
