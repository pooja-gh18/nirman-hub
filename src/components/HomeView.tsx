"use client";

import Image from "next/image";
import Link from "next/link";
import { DesertRoseAvatar } from "@/components/DesertRoseAvatar";
import { NirmanLogo } from "@/components/NirmanLogo";
import {
  ArrowRightIcon,
  ArticleIcon,
  AwardIcon,
  BookIcon,
  CalendarIcon,
  CommunityIcon,
  LeafSprig,
  LockIcon,
  MovieIcon,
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
  hasLogoImage = false,
}: HomeViewProps) {
  const { t } = useLanguage();
  const hasStarted = stats.totalCompleted > 0;
  const ctaLabel = hasStarted ? t.home.continueLearning : t.home.startLearning;
  const progressPct =
    stats.totalPlanned > 0
      ? Math.round((stats.totalCompleted / stats.totalPlanned) * 100)
      : 0;

  return (
    <div className="flex flex-col">
      {/* Campus or custom banner with Community icon top right */}
      <div className="relative h-48 w-full overflow-hidden bg-mud">
        {bannerUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={bannerUrl}
            alt={profile.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <Image
            src="/campus.jpg"
            alt={t.common.brand}
            fill
            priority
            sizes="(max-width: 430px) 100vw, 430px"
            className="object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-mud-dark/70 via-mud-dark/15 to-black/25" />

        <div className="absolute top-3.5 left-4">
          <NirmanLogo hasLogoImage={hasLogoImage} variant="pill" />
        </div>

        <Link
          href="/community"
          aria-label={t.nav.community}
          title={t.nav.communityComingSoon}
          className="tap-scale absolute top-3 right-3.5 inline-flex h-10 w-10 items-center justify-center rounded-full bg-cream/90 backdrop-blur-sm text-mud shadow-sm border border-line/70 hover:bg-leaf-pale"
        >
          <CommunityIcon className="h-5 w-5" />
        </Link>
      </div>

      {/* Overlapping profile identity card */}
      <div className="px-4 -mt-12 relative z-10">
        <div className="rounded-3xl bg-card border border-line shadow-[0_6px_22px_rgba(107,74,50,0.08)] p-4 flex items-center gap-4">
          <DesertRoseAvatar
            avatarUrl={avatarUrl}
            initials={profile.avatarInitials}
            alt={profile.name}
            size="lg"
          />

          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-[21px] font-bold text-mud leading-snug truncate">
              {profile.name}
            </h1>
            <p className="text-sm font-medium text-leaf">{t.common.youthSubtitle}</p>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-leaf-pale px-2.5 py-0.5 text-[11px] font-semibold text-leaf-dark">
              <span className="h-1.5 w-1.5 rounded-full bg-leaf" />
              {profile.batchName}
            </div>
          </div>
        </div>
      </div>

      {/* Progress Section */}
      <section className="px-4 mt-4">
        <div className="relative overflow-hidden rounded-3xl bg-card border border-line shadow-[0_6px_22px_rgba(107,74,50,0.06)] p-5">
          <LeafSprig className="pointer-events-none absolute -top-1 -right-2 w-20 h-10 text-leaf-light opacity-60" />

          <div className="flex items-end justify-between gap-2 relative">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-mud-soft">
                {t.home.progressEyebrow}
              </p>
              <h2 className="font-serif text-lg font-semibold text-mud mt-0.5">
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

          <div className="mt-4 rounded-2xl bg-gradient-to-r from-leaf to-leaf-dark p-4 text-cream flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-cream/18 ring-1 ring-cream/25">
                <AwardIcon className="h-6 w-6 text-leaf-light" />
              </span>
              <div>
                <p className="text-xs font-medium text-leaf-pale">
                  {t.home.totalPoints}
                </p>
                <p className="text-2xl font-bold leading-none mt-1">
                  {stats.points}{" "}
                  <span className="text-sm font-medium text-leaf-pale">
                    {t.common.pts}
                  </span>
                </p>
              </div>
            </div>
            <div className="text-right">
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

          <div className="mt-3">
            <div className="h-2 w-full rounded-full bg-cream-dark overflow-hidden">
              <div
                className="h-full rounded-full bg-leaf transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-cream border border-line/80 p-3 text-center">
              <span className="mx-auto inline-flex h-8 w-8 items-center justify-center rounded-xl bg-leaf-pale text-leaf-dark">
                <BookIcon className="h-4 w-4" />
              </span>
              <p className="mt-2 text-xl font-bold text-mud leading-none">
                {stats.booksCompleted}
              </p>
              <p className="mt-1 text-[11px] font-medium text-ink-muted">
                {t.home.books}
              </p>
            </div>

            <div className="rounded-2xl bg-cream border border-line/80 p-3 text-center">
              <span className="mx-auto inline-flex h-8 w-8 items-center justify-center rounded-xl bg-pending-soft text-pending">
                <MovieIcon className="h-4 w-4" />
              </span>
              <p className="mt-2 text-xl font-bold text-mud leading-none">
                {stats.moviesCompleted}
              </p>
              <p className="mt-1 text-[11px] font-medium text-ink-muted">
                {t.home.movies}
              </p>
            </div>

            <div className="rounded-2xl bg-cream border border-line/80 p-3 text-center">
              <span className="mx-auto inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFE6DA] text-mud">
                <ArticleIcon className="h-4 w-4" />
              </span>
              <p className="mt-2 text-xl font-bold text-mud leading-none">
                {stats.articlesCompleted}
              </p>
              <p className="mt-1 text-[11px] font-medium text-ink-muted">
                {t.home.articles}
              </p>
            </div>
          </div>

          {stats.videosCompleted > 0 && (
            <p className="mt-2.5 text-center text-[11px] font-medium text-ink-muted">
              {fmt(t.home.extraVideos, {
                count: stats.videosCompleted,
                label:
                  stats.videosCompleted === 1
                    ? t.home.videoSingular
                    : t.home.videoPlural,
              })}
            </p>
          )}
        </div>
      </section>

      {/* Primary Start / Continue Learning button */}
      <div className="px-4 mt-4">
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
      </div>

      {/* Gentle Letter to Self prompt once Workshop 1.0 starts */}
      {letter?.status === "can_write" && (
        <div className="px-4 mt-3">
          <Link
            href="/journey"
            className="tap-scale flex items-center justify-between gap-3 rounded-2xl bg-pending-soft border border-pending/40 px-4 py-3 text-mud"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <LockIcon className="h-4 w-4 text-pending shrink-0" />
              <span className="text-xs font-bold truncate">
                {t.home.letterPrompt}
              </span>
            </span>
            <ArrowRightIcon className="h-4 w-4 text-pending shrink-0" />
          </Link>
        </div>
      )}

      {/* Next upcoming activity preview */}
      {nextActivity && (
        <section className="px-4 mt-4 mb-2">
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
              {t.common.resourceTypes[nextActivity.type]} •{" "}
              {fmt(t.home.pointsOnReflection, { points: nextActivity.points })}
            </p>
          </Link>
        </section>
      )}
    </div>
  );
}
