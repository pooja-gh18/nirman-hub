"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  saveMeetingReflectionAction,
  submitLetterAction,
  toggleMeetingAttendanceAction,
} from "@/app/actions/journey";
import {
  CloseIcon,
  LockIcon,
  SparkLeafIcon,
} from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import { MeetingFlower } from "@/components/MeetingFlower";
import {
  formatISTTimestamp,
  formatLongDate,
  getMeetingAttendanceUnlockMs,
  resolveLocalizedQuestion,
} from "@/lib/dates";
import { fmt } from "@/lib/i18n";
import type {
  JourneyMonth,
  JourneyReflectionEntry,
  LetterState,
} from "@/types/nirman";

interface JourneyViewProps {
  months: JourneyMonth[];
  preworkshopSummary: {
    title: string;
    status: "completed" | "pending";
    completedCount: number;
    totalCount: number;
    note: string;
    reflections?: JourneyReflectionEntry[];
  };
  letter: LetterState;
  todayIST: string;
}

type ModalPayload =
  | {
      kind: "reflection";
      title: string;
      subtitle: string;
      note: string;
      status: string;
      entries?: JourneyReflectionEntry[];
      monthNumber?: number;
    }
  | { kind: "letter" };

const CANVAS_W = 890;
const CANVAS_H = 1780;

const pctX = (x: number) => `${((x / CANVAS_W) * 100).toFixed(4)}%`;
const pctY = (y: number) => `${((y / CANVAS_H) * 100).toFixed(4)}%`;

// Soft raised 3D clay/card styles
const CARD_3D_BASE =
  "border-b-[3px] transition-all duration-150 active:translate-y-[2px] active:border-b";
const CARD_3D_CONTAINER = "border-b-[3px] transition-all duration-150";

function getSafeMeetingHref(raw: string | null | undefined): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function JourneyView({
  months,
  preworkshopSummary,
  letter,
  todayIST,
}: JourneyViewProps) {
  const router = useRouter();
  const { language, t } = useLanguage();
  const [modal, setModal] = useState<ModalPayload | null>(null);
  const [letterText, setLetterText] = useState("");
  const [letterError, setLetterError] = useState<string | null>(null);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [reflectionDraft, setReflectionDraft] = useState("");
  const [reflectionMsg, setReflectionMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [optimisticAttended, setOptimisticAttended] = useState<
    Record<string, boolean>
  >({});
  const [nowMs, setNowMs] = useState<number>(() =>
    Date.parse(`${todayIST}T00:00:00+05:30`)
  );
  const [isPending, startTransition] = useTransition();

  // Unlock "Mark attended" precisely at 30 min after meeting start (IST) without refresh
  useEffect(() => {
    const MAX_TIMEOUT_MS = 2_147_483_647;
    let nextTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = () => {
      if (nextTimer !== null) {
        clearTimeout(nextTimer);
        nextTimer = null;
      }
      const now = Date.now();
      setNowMs(now);

      let earliestFuture: number | null = null;
      for (const m of months) {
        const mtg = m.meeting;
        if (!mtg) continue;
        const unlockMs = getMeetingAttendanceUnlockMs(
          mtg.meetingDate,
          mtg.meetingTime
        );
        if (unlockMs !== null && unlockMs > now) {
          if (earliestFuture === null || unlockMs < earliestFuture) {
            earliestFuture = unlockMs;
          }
        }
      }

      if (earliestFuture !== null) {
        const delay = Math.min(MAX_TIMEOUT_MS, Math.max(0, earliestFuture - now + 150));
        nextTimer = setTimeout(scheduleNext, delay);
      }
    };

    const initTimer = setTimeout(scheduleNext, 0);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        scheduleNext();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearTimeout(initTimer);
      if (nextTimer !== null) clearTimeout(nextTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [months]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const [bottomSpacerPx, setBottomSpacerPx] = useState<number | null>(null);

  useEffect(() => {
    const prevRestoration =
      typeof window !== "undefined" && "scrollRestoration" in window.history
        ? window.history.scrollRestoration
        : null;
    if (prevRestoration !== null) {
      window.history.scrollRestoration = "manual";
    }

    const measureTabBar = () => {
      const nav = document.querySelector<HTMLElement>('nav[class*="fixed"]');
      if (nav && nav.offsetParent !== null) {
        // Rendered nav height already includes safe-area bottom padding
        setBottomSpacerPx(Math.floor(nav.getBoundingClientRect().height));
      } else {
        setBottomSpacerPx(null);
      }
    };

    measureTabBar();

    let stopped = false;
    const scrollToEnd = () => {
      if (stopped) return;
      bottomRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
    };

    const stopAutoScroll = () => {
      if (stopped) return;
      stopped = true;
      observer?.disconnect();
      window.clearTimeout(stopTimer);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("touchstart", stopAutoScroll);
      window.removeEventListener("wheel", stopAutoScroll);
      window.removeEventListener("pointerdown", stopAutoScroll);
    };

    window.addEventListener("touchstart", stopAutoScroll, { passive: true });
    window.addEventListener("wheel", stopAutoScroll, { passive: true });
    window.addEventListener("pointerdown", stopAutoScroll, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && sceneRef.current) {
      observer = new ResizeObserver(() => {
        if (!stopped) scrollToEnd();
      });
      observer.observe(sceneRef.current);
    }

    // Immediate + post-layout + delayed passes (handles Next.js navigation scroll-to-top)
    scrollToEnd();
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      scrollToEnd();
      raf2 = requestAnimationFrame(scrollToEnd);
    });
    const t1 = window.setTimeout(scrollToEnd, 120);
    const t2 = window.setTimeout(scrollToEnd, 350);
    const stopTimer = window.setTimeout(stopAutoScroll, 1000);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(stopTimer);
      observer?.disconnect();
      window.removeEventListener("touchstart", stopAutoScroll);
      window.removeEventListener("wheel", stopAutoScroll);
      window.removeEventListener("pointerdown", stopAutoScroll);
      if (prevRestoration !== null) {
        window.history.scrollRestoration = prevRestoration;
      }
    };
  }, []);

  function handleToggleAttendance(meetingId: string, nextAttended: boolean) {
    setAttendanceError(null);
    setOptimisticAttended((prev) => ({ ...prev, [meetingId]: nextAttended }));
    startTransition(async () => {
      const res = await toggleMeetingAttendanceAction({
        meetingId,
        attended: nextAttended,
      });
      if (!res.ok) {
        setOptimisticAttended((prev) => {
          const copy = { ...prev };
          delete copy[meetingId];
          return copy;
        });
        setAttendanceError(res.error ?? t.journey.errorUpdateAttendance);
        return;
      }
      router.refresh();
    });
  }

  function handleSaveMeetingReflection(
    meetingId: string,
    questionSnapshot: string
  ) {
    setReflectionMsg(null);
    startTransition(async () => {
      const res = await saveMeetingReflectionAction({
        meetingId,
        questionSnapshot,
        content: reflectionDraft,
      });
      if (!res.ok) {
        setReflectionMsg({
          type: "err",
          text: res.error ?? t.journey.errorSaveMeetingReflection,
        });
        return;
      }
      setReflectionMsg({ type: "ok", text: t.journey.reflectionSavedMsg });
      router.refresh();
    });
  }

  function formatMeetingTime(hhmm: string | null): string {
    if (!hhmm) return "";
    const [hStr, mStr] = hhmm.split(":");
    const h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m)) return `${hhmm} ${t.journey.meetingIst}`;
    const suffix = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, "0")} ${suffix} ${t.journey.meetingIst}`;
  }

  function formatShortMeetingDate(dateStr: string): string {
    const [y, m, d] = dateStr.split("-").map(Number);
    if (!y || !m || !d) return dateStr;
    return new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
    }).format(new Date(Date.UTC(y, m - 1, d)));
  }

  function handleSubmitLetter() {
    setLetterError(null);
    startTransition(async () => {
      const res = await submitLetterAction(letterText);
      if (!res.ok) {
        setLetterError(res.error ?? t.journey.errorSaveLetter);
        return;
      }
      setLetterText("");
      setModal(null);
      router.refresh();
    });
  }

  const letterBadge =
    letter.status === "can_write"
      ? {
          label: t.journey.letterWriteNow,
          sub: t.journey.letterOneTimeSeal,
          tone: "text-leaf-dark",
          cardStyle:
            "bg-[#F3FAF0] border-[#8CC077] border-b-[#3F6B35] shadow-[0_6px_14px_rgba(63,107,53,0.22),inset_0_1px_0_rgba(255,255,255,0.9)]",
        }
      : letter.status === "unlocked"
      ? {
          label: t.journey.letterUnlocked,
          sub: t.journey.letterTapToRead,
          tone: "text-leaf-dark",
          cardStyle:
            "bg-[#F3FAF0] border-[#8CC077] border-b-[#3F6B35] shadow-[0_6px_14px_rgba(63,107,53,0.22),inset_0_1px_0_rgba(255,255,255,0.9)]",
        }
      : letter.status === "sealed_until_w2"
      ? {
          label: t.journey.letterSealed,
          sub: fmt(t.journey.letterOpensOn, {
            date: formatLongDate(letter.unlockDate),
          }),
          tone: "text-pending",
          cardStyle:
            "bg-[#FFF9EE] border-[#E8C89B] border-b-[#B5824C] shadow-[0_6px_14px_rgba(107,74,50,0.22),inset_0_1px_0_rgba(255,255,255,0.95)]",
        }
      : {
          label: t.journey.letterLocked,
          sub: fmt(t.journey.letterStartsOn, {
            date: formatLongDate(letter.workshop1Date),
          }),
          tone: "text-mud-soft",
          cardStyle:
            "bg-[#FFFDF8] border-[#DFD2BD] border-b-[#B9A486] shadow-[0_6px_14px_rgba(107,74,50,0.18),inset_0_1px_0_rgba(255,255,255,0.95)]",
        };

  return (
    <div className="px-0 md:px-6 lg:px-8 pt-2 md:pt-4 lg:pt-6 pb-0 md:pb-6 w-full max-w-[926px] mx-auto">
      {/* Sticky Saved / Active / Milestone legend bar */}
      <div className="sticky top-[62px] lg:top-[68px] z-30 mx-3 md:mx-0 mb-2 md:mb-4 rounded-2xl bg-card/95 backdrop-blur-md border border-line border-b-2 border-b-[#D4C3A8] px-3.5 py-2 md:py-2.5 flex items-center justify-between text-[11px] font-semibold text-ink-muted shadow-[0_6px_16px_rgba(107,74,50,0.12)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-leaf text-cream font-bold text-[10px] shadow-[0_2px_0_#284721]">
            R
          </span>
          {t.journey.legendSaved}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-pending text-cream font-bold text-[10px] shadow-[0_2px_0_#B46316]">
            R
          </span>
          {t.journey.legendActive}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FDE172] border border-[#D4A71E] text-[#5B3B0A] font-bold text-[9px] whitespace-nowrap shadow-[0_2px_0_#B78A10]">
            .1
          </span>
          {t.journey.legendMilestone}
        </span>
      </div>

      {/* Full-width scene: taller 890:2400 on phones, 890:1780 on tablet/laptop */}
      <div className="relative w-full overflow-hidden md:rounded-3xl md:border md:border-line md:shadow-[0_14px_34px_rgba(107,74,50,0.16)] bg-[#DCE9C8]">
        <div
          ref={sceneRef}
          className="relative w-full aspect-[890/2400] md:aspect-[890/1780]"
        >
          {/* Background illustration stretched vertically on phones to fill 890:2400 */}
          <Image
            src="/journey/journey-bg.jpg"
            alt=""
            aria-hidden="true"
            fill
            priority
            sizes="(max-width: 767px) 100vw, (max-width: 1023px) 100vw, 926px"
            className="pointer-events-none object-fill md:object-cover select-none"
          />

          {/* "Keep growing" label: centre x 445, y 50 */}
          <div
            className="absolute z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap"
            style={{ left: pctX(445), top: pctY(50) }}
          >
            <span className="inline-flex items-center gap-1 rounded-full bg-card/90 backdrop-blur-xs border border-line border-b-2 border-b-[#C9B79B] px-2.5 md:px-3 py-0.5 text-[9.5px] md:text-xs font-bold uppercase tracking-[0.12em] text-leaf-dark shadow-[0_4px_10px_rgba(47,82,39,0.16)]">
              ∞ {t.journey.keepGrowing}
            </span>
          </div>

          {/* .2 Workshop House: x 361, y 62, keeps 210:158 aspect ratio */}
          <div
            className="absolute z-10 aspect-[210/158]"
            style={{
              left: pctX(361),
              top: pctY(62),
              width: pctX(210),
            }}
          >
            <Image
              src="/journey/workshop-house.png"
              alt={`.2 ${t.journey.workshopLabel}`}
              fill
              sizes="(max-width: 767px) 24vw, 220px"
              className="object-contain drop-shadow-[0_10px_16px_rgba(62,42,24,0.28)] select-none"
            />
            <div
              className="pointer-events-none absolute [container-type:size] flex items-center justify-center"
              style={{ left: "29%", top: "20%", width: "31%", height: "24%" }}
            >
              <div className="h-full w-full rounded-[14cqh] bg-gradient-to-b from-[#FFE680] to-[#F3C132] border border-[#C99614] border-b-[2px] border-b-[#A17408] flex flex-col items-center justify-center text-center leading-none overflow-hidden px-[4cqw] shadow-[0_2px_6px_rgba(74,47,5,0.28)]">
                <span className="font-extrabold text-[#4A2F05] text-[44cqh] leading-none whitespace-nowrap">
                  .2
                </span>
                <span className="font-extrabold uppercase tracking-[0.04em] text-[#4A2F05] text-[20cqh] leading-tight whitespace-nowrap">
                  {t.journey.workshopLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Unlock-date pill below .2 house at y 228 */}
          <div
            className="absolute z-10 -translate-x-1/2 whitespace-nowrap max-w-[92%]"
            style={{ left: pctX(466), top: pctY(228) }}
          >
            <span className="inline-flex items-center gap-1 md:gap-1.5 rounded-full bg-card/95 border border-line border-b-2 border-b-[#C9B79B] px-2.5 md:px-3 py-0.5 md:py-1 text-[9.5px] md:text-xs font-bold text-mud shadow-[0_5px_12px_rgba(107,74,50,0.18)]">
              <LockIcon className="h-2.5 w-2.5 md:h-3 md:w-3 text-leaf shrink-0" />
              {letter.status === "unlocked"
                ? t.journey.letterUnlockedBanner
                : fmt(t.journey.letterUnlocksBanner, {
                    date: formatLongDate(letter.unlockDate),
                  })}
            </span>
          </div>

          {/* 12 Monthly Meetings: odd flower centre x=385 (card left), even x=505 (card right) */}
          {months.map((month) => {
            const isOdd = month.monthNumber % 2 === 1;
            const nodeX = isOdd ? 385 : 505;
            const nodeY = 1430 - (month.monthNumber - 1) * 100;
            const meeting = month.meeting ?? null;
            const attended = meeting
              ? optimisticAttended[meeting.id] ?? meeting.attended
              : false;
            const unlockMs = meeting
              ? getMeetingAttendanceUnlockMs(meeting.meetingDate, meeting.meetingTime)
              : null;
            const canToggleAttendance = Boolean(
              unlockMs !== null && nowMs >= unlockMs
            );
            const hasReflections = (month.reflections?.length ?? 0) > 0;
            const isCurrent = month.status === "current";
            const monthLabel = fmt(t.journey.monthLabel, {
              n: month.monthNumber,
            });
            const meetingDateLabel = meeting?.meetingDate
              ? `${formatShortMeetingDate(meeting.meetingDate)}${
                  meeting.meetingTime
                    ? ` • ${formatMeetingTime(meeting.meetingTime)}`
                    : ""
                }`
              : t.journey.meetingTba;

            const flagClasses =
              attended || hasReflections
                ? "bg-gradient-to-b from-[#4F8542] to-[#3F6B35] border-b-2 border-[#284721] text-cream"
                : isCurrent || canToggleAttendance
                ? "bg-gradient-to-b from-[#F59F47] to-[#E8892B] border-b-2 border-[#B46316] text-cream"
                : "bg-[#EFE6D6] border-b-2 border-[#C5B194] text-mud-soft";

            const cardClasses =
              attended || hasReflections
                ? "bg-[#F6FBF3]/95 border-[#A8C686] border-b-[#3F6B35]"
                : isCurrent || canToggleAttendance
                ? "bg-[#FFF9F0]/95 border-[#F2C18B] border-b-[#E8892B]"
                : "bg-[#FFFDF8]/95 border-[#DFD2BD] border-b-[#BFA98A]";

            const openMonthModal = () => {
              setAttendanceError(null);
              setReflectionMsg(null);
              setReflectionDraft(meeting?.reflection?.content ?? "");
              setModal({
                kind: "reflection",
                title: `${monthLabel}: ${t.journey.meetingTitle}`,
                subtitle: meeting?.meetingDate
                  ? `${formatLongDate(meeting.meetingDate)}${
                      meeting.meetingTime
                        ? ` • ${formatMeetingTime(meeting.meetingTime)}`
                        : ""
                    }`
                  : t.journey.meetingTba,
                note: month.reflectionNote ?? month.reflectionPrompt,
                status: attended
                  ? t.journey.attendedBadge
                  : hasReflections
                  ? fmt(
                      month.completedCount === 1
                        ? t.journey.savedReflectionsSingular
                        : t.journey.savedReflectionsPlural,
                      { count: month.completedCount }
                    )
                  : isCurrent
                  ? t.journey.activeMonthNoReflections
                  : t.journey.upcomingMonth,
                entries: month.reflections,
                monthNumber: month.monthNumber,
              });
            };

            return (
              <div
                key={month.monthNumber}
                className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                style={{ left: pctX(nodeX), top: pctY(nodeY) }}
              >
                {/* Flower marker: closed bud before attending, full bloom once attended */}
                <button
                  type="button"
                  disabled={isPending && Boolean(meeting)}
                  onClick={() => {
                    if (meeting && canToggleAttendance) {
                      handleToggleAttendance(meeting.id, !attended);
                    } else {
                      openMonthModal();
                    }
                  }}
                  aria-label={
                    attended
                      ? `${monthLabel} — ${t.journey.attendedBadge}`
                      : canToggleAttendance
                      ? `${monthLabel} — ${t.journey.markAttended}`
                      : monthLabel
                  }
                  title={
                    attended
                      ? t.journey.undoAttendance
                      : canToggleAttendance
                      ? t.journey.markAttended
                      : unlockMs !== null
                      ? fmt(t.journey.availableFrom, {
                          time: formatISTTimestamp(unlockMs),
                        })
                      : meeting?.meetingDate
                      ? t.journey.attendanceNoTime
                      : t.journey.attendanceNoDate
                  }
                  className={`relative inline-flex items-center justify-center rounded-full transition-transform cursor-pointer ${
                    canToggleAttendance ? "active:scale-95 hover:scale-105" : "opacity-90"
                  }`}
                >
                  <MeetingFlower attended={attended} canToggle={canToggleAttendance} />
                </button>

                {/* Raised 3D Month Card beside flower (left for odd, right for even) */}
                <div
                  className={`absolute top-1/2 -translate-y-1/2 w-[114px] md:w-[162px] rounded-xl md:rounded-2xl border px-1.5 md:px-2.5 py-1 md:py-1.5 shadow-[0_6px_14px_rgba(107,74,50,0.20),inset_0_1px_0_rgba(255,255,255,0.9)] ${CARD_3D_CONTAINER} ${cardClasses} ${
                    isOdd
                      ? "right-[calc(100%+6px)] md:right-[calc(100%+12px)] text-right"
                      : "left-[calc(100%+6px)] md:left-[calc(100%+12px)] text-left"
                  }`}
                >
                  <div
                    className={`flex items-center gap-1 md:gap-2 ${
                      isOdd ? "flex-row-reverse" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={openMonthModal}
                      title={t.journey.openFlagTitle}
                      aria-label={`${monthLabel} — ${t.journey.openFlagTitle}`}
                      className={`tap-scale inline-flex h-5 w-5 md:h-7 md:w-7 shrink-0 items-center justify-center rounded-md md:rounded-lg font-serif text-[10px] md:text-xs font-bold shadow-xs cursor-pointer ${flagClasses}`}
                    >
                      R
                    </button>
                    <button
                      type="button"
                      onClick={openMonthModal}
                      className={`min-w-0 flex-1 cursor-pointer ${
                        isOdd ? "text-right" : "text-left"
                      }`}
                    >
                      <p className="text-[11px] md:text-[12px] font-bold text-mud leading-tight truncate">
                        {monthLabel}
                      </p>
                      <p className="text-[9px] md:text-[10px] font-medium text-ink-muted leading-tight truncate">
                        {meetingDateLabel}
                      </p>
                    </button>
                  </div>

                  {(() => {
                    const safeHref = getSafeMeetingHref(meeting?.meetingLink);
                    if (!safeHref) return null;
                    return (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="relative z-10 mt-1.5 inline-flex w-full min-h-[24px] md:min-h-[26px] items-center justify-center rounded-md md:rounded-lg bg-leaf hover:bg-leaf-dark active:bg-leaf-dark px-2 py-1 text-[9.5px] md:text-[10.5px] font-bold text-cream whitespace-nowrap cursor-pointer"
                      >
                        {t.journey.joinMeeting}
                      </a>
                    );
                  })()}
                </div>
              </div>
            );
          })}

          {/* .1 Workshop House: x 340, y 1480, keeps 210:158 aspect ratio */}
          <div
            className="absolute z-10 aspect-[210/158]"
            style={{
              left: pctX(340),
              top: pctY(1480),
              width: pctX(210),
            }}
          >
            <Image
              src="/journey/workshop-house.png"
              alt={`.1 ${t.journey.workshopLabel}`}
              fill
              sizes="(max-width: 767px) 24vw, 220px"
              className="object-contain drop-shadow-[0_10px_16px_rgba(62,42,24,0.28)] select-none"
            />
            <div
              className="pointer-events-none absolute [container-type:size] flex items-center justify-center"
              style={{ left: "29%", top: "20%", width: "31%", height: "24%" }}
            >
              <div className="h-full w-full rounded-[14cqh] bg-gradient-to-b from-[#FFE680] to-[#F3C132] border border-[#C99614] border-b-[2px] border-b-[#A17408] flex flex-col items-center justify-center text-center leading-none overflow-hidden px-[4cqw] shadow-[0_2px_6px_rgba(74,47,5,0.28)]">
                <span className="font-extrabold text-[#4A2F05] text-[44cqh] leading-none whitespace-nowrap">
                  .1
                </span>
                <span className="font-extrabold uppercase tracking-[0.04em] text-[#4A2F05] text-[20cqh] leading-tight whitespace-nowrap">
                  {t.journey.workshopLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Letter to Self card: x 562, y 1520 */}
          <button
            type="button"
            onClick={() => {
              setLetterError(null);
              setModal({ kind: "letter" });
            }}
            className={`absolute z-20 w-[118px] md:w-[152px] rounded-xl md:rounded-2xl border px-2 md:px-2.5 py-1.5 md:py-2 text-left cursor-pointer ${CARD_3D_BASE} ${letterBadge.cardStyle}`}
            style={{ left: pctX(562), top: pctY(1520) }}
          >
            <span
              className={`inline-flex items-center gap-0.5 md:gap-1 text-[9px] md:text-[10px] font-bold uppercase tracking-wide ${letterBadge.tone}`}
            >
              {letter.status !== "can_write" && letter.status !== "unlocked" && (
                <LockIcon className="h-2.5 w-2.5 md:h-3 md:w-3 shrink-0" />
              )}
              {letterBadge.label}
            </span>
            <p className="text-[11px] md:text-[12.5px] font-bold text-mud leading-tight mt-0.5 truncate">
              {t.journey.letterTitle}
            </p>
            <p className="text-[9px] md:text-[10px] text-ink-muted leading-tight mt-0.5 truncate">
              {letterBadge.sub}
            </p>
          </button>

          {/* Pre-workshop card: x 360, y 1652 */}
          <button
            type="button"
            onClick={() =>
              setModal({
                kind: "reflection",
                title: t.journey.preworkshopTitle,
                subtitle: fmt(t.journey.preworkshopDoneCount, {
                  done: preworkshopSummary.completedCount,
                  total: preworkshopSummary.totalCount,
                }),
                note: preworkshopSummary.note,
                status:
                  preworkshopSummary.status === "completed"
                    ? t.journey.preworkshopComplete
                    : t.journey.preworkshopInProgress,
                entries: preworkshopSummary.reflections,
              })
            }
            className={`absolute z-20 flex items-center gap-1.5 md:gap-2.5 rounded-xl md:rounded-2xl border px-2 md:px-4 py-1.5 md:py-2.5 shadow-[0_7px_16px_rgba(107,74,50,0.24),inset_0_1px_0_rgba(255,255,255,0.9)] cursor-pointer ${CARD_3D_BASE} ${
              preworkshopSummary.status === "completed"
                ? "bg-[#F4FAF1]/95 border-[#8CC077] border-b-[#3F6B35]"
                : "bg-[#FFF9F0]/95 border-[#F2C18B] border-b-[#E8892B]"
            }`}
            style={{ left: pctX(360), top: pctY(1652) }}
          >
            <span
              className={`inline-flex h-6 w-6 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-full text-cream shadow-xs ${
                preworkshopSummary.status === "completed"
                  ? "bg-gradient-to-b from-[#4F8542] to-[#3F6B35]"
                  : "bg-gradient-to-b from-[#F59F47] to-[#E8892B]"
              }`}
            >
              <SparkLeafIcon className="h-3.5 w-3.5 md:h-5 md:w-5" />
            </span>
            <div className="text-left whitespace-nowrap">
              <p className="font-serif text-[11px] md:text-sm font-bold text-mud leading-tight">
                {t.journey.preworkshopTitle}
              </p>
              <p
                className={`text-[9.5px] md:text-[11px] font-bold ${
                  preworkshopSummary.status === "completed"
                    ? "text-leaf"
                    : "text-pending"
                }`}
              >
                {fmt(t.journey.doneSlashTotal, {
                  done: preworkshopSummary.completedCount,
                  total: preworkshopSummary.totalCount,
                })}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Phone bottom spacer equal to the exact tab bar height (no extra 12px gap) */}
      <div
        className="md:hidden w-full bg-[#DCE9C8]"
        style={{
          height: bottomSpacerPx
            ? `${bottomSpacerPx}px`
            : "calc(66px + env(safe-area-inset-bottom))",
        }}
        aria-hidden="true"
      />

      {/* Anchor placed AFTER the spacer so scrolling to it reveals the full Pre-workshop card */}
      <div ref={bottomRef} aria-hidden="true" />

      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center md:p-4 justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setModal(null)}
        >
          <div
            className="w-full max-w-[430px] md:max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-card border border-line p-5 pb-8 md:pb-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                {modal.kind === "letter" ? (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        letter.status === "can_write" || letter.status === "unlocked"
                          ? "bg-leaf-pale text-leaf-dark"
                          : "bg-pending-soft text-pending"
                      }`}
                    >
                      {letter.status === "sealed_until_w2" && (
                        <LockIcon className="h-3 w-3" />
                      )}
                      {letter.status === "can_write"
                        ? t.journey.letterBadgeWrite
                        : letter.status === "unlocked"
                        ? t.journey.letterBadgeUnlocked
                        : letter.status === "sealed_until_w2"
                        ? fmt(t.journey.letterBadgeSealed, {
                            date: formatLongDate(letter.unlockDate),
                          })
                        : fmt(t.journey.letterBadgeLocked, {
                            date: formatLongDate(letter.workshop1Date),
                          })}
                    </span>
                    <h3 className="mt-2 font-serif text-lg font-bold text-mud">
                      {t.journey.letterTitle}
                    </h3>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full bg-leaf-pale px-2.5 py-0.5 text-[11px] font-bold text-leaf-dark">
                      {modal.status}
                    </span>
                    <h3 className="mt-2 font-serif text-lg font-bold text-mud">
                      {modal.title}
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {modal.subtitle}
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label={t.common.close}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cream text-mud cursor-pointer"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            {modal.kind === "letter" ? (
              letter.status === "can_write" ? (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-ink-muted">
                    {t.journey.letterWriteIntroBefore}
                    <strong className="text-mud">
                      {fmt(t.journey.letterWriteIntroStrong, {
                        date: formatLongDate(letter.unlockDate),
                      })}
                    </strong>
                    {t.journey.letterWriteIntroAfter}
                  </p>
                  <textarea
                    rows={6}
                    value={letterText}
                    onChange={(e) => setLetterText(e.target.value)}
                    placeholder={t.journey.letterPlaceholder}
                    className="w-full rounded-2xl bg-cream border border-line p-3.5 text-sm leading-relaxed text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                  />
                  {letterError && (
                    <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending">
                      {letterError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleSubmitLetter}
                    className="tap-scale w-full rounded-2xl bg-leaf hover:bg-leaf-dark py-3 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
                  >
                    {isPending ? t.journey.sealingLetter : t.journey.sealLetterBtn}
                  </button>
                </div>
              ) : letter.status === "unlocked" && letter.content ? (
                <div className="rounded-2xl bg-cream border border-line p-4 space-y-2">
                  {letter.writtenAt && (
                    <p className="text-[11px] font-bold uppercase tracking-wider text-leaf-dark">
                      {fmt(t.journey.letterWrittenOn, {
                        date: formatLongDate(letter.writtenAt),
                      })}
                    </p>
                  )}
                  <p className="text-sm leading-relaxed text-ink whitespace-pre-wrap">
                    {letter.content}
                  </p>
                </div>
              ) : letter.status === "sealed_until_w2" ? (
                <div className="rounded-2xl bg-pending-soft/70 border border-pending/30 p-4 text-sm leading-relaxed text-mud">
                  {fmt(t.journey.letterSealedBody, {
                    date: formatLongDate(letter.unlockDate),
                  })}
                </div>
              ) : (
                <div className="rounded-2xl bg-cream border border-line p-4 text-sm leading-relaxed text-ink-muted">
                  {fmt(t.journey.letterLockedBody, {
                    date: formatLongDate(letter.workshop1Date),
                  })}
                </div>
              )
            ) : modal.kind === "reflection" ? (
              <div className="space-y-3">
                {(() => {
                  const modalMonth = modal.monthNumber
                    ? months.find((m) => m.monthNumber === modal.monthNumber)
                    : null;
                  const modalMeeting = modalMonth?.meeting ?? null;
                  if (!modalMonth) return null;
                  const modalAttended = modalMeeting
                    ? optimisticAttended[modalMeeting.id] ?? modalMeeting.attended
                    : false;
                  const modalUnlockMs = modalMeeting
                    ? getMeetingAttendanceUnlockMs(
                        modalMeeting.meetingDate,
                        modalMeeting.meetingTime
                      )
                    : null;
                  const modalCanToggle = Boolean(
                    modalUnlockMs !== null && nowMs >= modalUnlockMs
                  );
                  const activeQuestion = modalMeeting
                    ? modalMeeting.reflection?.questionSnapshot ??
                      resolveLocalizedQuestion(
                        {
                          en: modalMeeting.reflectionQuestionEn,
                          hi: modalMeeting.reflectionQuestionHi,
                          mr: modalMeeting.reflectionQuestionMr,
                        },
                        language
                      )
                    : null;

                  return (
                    <>
                    <div className="rounded-2xl bg-cream border border-line p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <MeetingFlower
                            attended={modalAttended}
                            canToggle={modalCanToggle}
                            className="h-9 w-9 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-mud">
                              {t.journey.meetingTitle}
                            </p>
                            <p className="text-[11px] text-ink-muted">
                              {modalMeeting?.meetingDate
                                ? `${formatLongDate(modalMeeting.meetingDate)}${
                                    modalMeeting.meetingTime
                                      ? ` • ${formatMeetingTime(modalMeeting.meetingTime)}`
                                      : ""
                                  }`
                                : t.journey.meetingTba}
                            </p>
                          </div>
                        </div>
                        {modalAttended && (
                          <span className="rounded-full bg-leaf-pale border border-leaf-light px-2.5 py-0.5 text-[10.5px] font-bold text-leaf-dark shrink-0">
                            {t.journey.attendedBadge}
                          </span>
                        )}
                      </div>

                      {attendanceError && (
                        <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-1.5 text-[11px] font-semibold text-pending">
                          {attendanceError}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {(() => {
                          const safeModalHref = getSafeMeetingHref(
                            modalMeeting?.meetingLink
                          );
                          if (!safeModalHref) return null;
                          return (
                            <a
                              href={safeModalHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="tap-scale flex-1 min-w-[120px] inline-flex items-center justify-center rounded-xl bg-leaf hover:bg-leaf-dark px-3 py-2 text-xs font-bold text-cream cursor-pointer"
                            >
                              {t.journey.joinMeeting}
                            </a>
                          );
                        })()}
                        {modalMeeting && (modalCanToggle || modalAttended) ? (
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              handleToggleAttendance(modalMeeting.id, !modalAttended)
                            }
                            className={`tap-scale flex-1 min-w-[120px] rounded-xl px-3 py-2 text-xs font-bold border cursor-pointer disabled:opacity-60 ${
                              modalAttended
                                ? "bg-card border-line text-mud hover:bg-pending-soft hover:text-pending"
                                : "bg-pending-soft border-pending/50 text-pending hover:bg-pending hover:text-cream"
                            }`}
                          >
                            {modalAttended
                              ? t.journey.undoAttendance
                              : t.journey.markAttended}
                          </button>
                        ) : (
                          <div className="w-full space-y-1.5">
                            <button
                              type="button"
                              disabled
                              className="w-full rounded-xl px-3 py-2 text-xs font-bold border border-line bg-card text-ink-muted opacity-65 cursor-not-allowed"
                            >
                              {t.journey.markAttended}
                            </button>
                            <p className="text-[11px] text-ink-muted">
                              {modalUnlockMs !== null
                                ? fmt(t.journey.availableFrom, {
                                    time: formatISTTimestamp(modalUnlockMs),
                                  })
                                : modalMeeting?.meetingDate
                                ? t.journey.attendanceNoTime
                                : t.journey.attendanceNoDate}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {modalMeeting && activeQuestion && (
                      <div className="rounded-2xl bg-cream border border-line p-3.5 space-y-2.5">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider text-leaf-dark">
                          {t.journey.meetingReflectionLabel}
                        </p>
                        <p className="font-serif text-sm font-semibold text-mud leading-snug">
                          {activeQuestion}
                        </p>

                        {modalAttended ? (
                          <>
                            <p className="text-[11px] text-ink-muted leading-snug">
                              {t.calendar.reflectionAdminNotice}
                            </p>
                            <textarea
                              rows={3}
                              value={reflectionDraft}
                              onChange={(e) => setReflectionDraft(e.target.value)}
                              placeholder={t.journey.meetingReflectionPlaceholder}
                              className="w-full rounded-xl bg-card border border-line p-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                            />
                            {reflectionMsg && (
                              <p
                                className={`rounded-xl px-3 py-1.5 text-[11px] font-semibold border ${
                                  reflectionMsg.type === "ok"
                                    ? "bg-leaf-pale border-leaf-light text-leaf-dark"
                                    : "bg-pending-soft border-pending/40 text-pending"
                                }`}
                              >
                                {reflectionMsg.text}
                              </p>
                            )}
                            <button
                              type="button"
                              disabled={isPending || reflectionDraft.trim().length < 3}
                              onClick={() =>
                                handleSaveMeetingReflection(
                                  modalMeeting.id,
                                  activeQuestion
                                )
                              }
                              className="tap-scale w-full rounded-xl bg-leaf hover:bg-leaf-dark py-2 text-xs font-bold text-cream disabled:opacity-50 cursor-pointer"
                            >
                              {isPending
                                ? t.journey.savingReflection
                                : t.journey.saveReflection}
                            </button>
                          </>
                        ) : (
                          <p className="text-xs text-ink-muted">
                            {t.journey.answerAfterAttending}
                          </p>
                        )}
                      </div>
                    )}
                    </>
                  );
                })()}

                {modal.entries && modal.entries.length > 0 ? (
                  <div className="space-y-2.5">
                    {modal.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-2xl bg-cream border border-line p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10.5px] font-bold uppercase tracking-wider text-leaf-dark">
                            {entry.sectionName ?? t.common.resourceTypes[entry.type]}
                          </span>
                          <span className="text-[10.5px] text-ink-muted">
                            {formatLongDate(entry.submittedAt)}
                          </span>
                        </div>
                        <p className="mt-1 font-serif text-sm font-bold text-mud">
                          {entry.title}
                        </p>
                        <p className="mt-1.5 text-sm leading-relaxed text-ink whitespace-pre-wrap">
                          {entry.note}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : !modal.monthNumber ? (
                  <div className="rounded-2xl bg-cream border border-line p-4">
                    <p className="text-sm leading-relaxed text-ink">{modal.note}</p>
                  </div>
                ) : null}
              </div>
            ) : null}

            {!(modal.kind === "letter" && letter.status === "can_write") && (
              <button
                type="button"
                onClick={() => setModal(null)}
                className="w-full rounded-2xl bg-leaf py-3 text-sm font-bold text-cream cursor-pointer"
              >
                {t.common.close}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
