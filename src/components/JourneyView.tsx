"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { submitLetterAction } from "@/app/actions/journey";
import {
  CheckIcon,
  CloseIcon,
  LockIcon,
  SparkLeafIcon,
  TreeIllustration,
} from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";
import { formatLongDate } from "@/lib/dates";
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
}

type ModalPayload =
  | {
      kind: "reflection";
      title: string;
      subtitle: string;
      note: string;
      status: string;
      entries?: JourneyReflectionEntry[];
    }
  | { kind: "letter" };

export function JourneyView({
  months,
  preworkshopSummary,
  letter,
}: JourneyViewProps) {
  const router = useRouter();
  const { t } = useLanguage();
  const [modal, setModal] = useState<ModalPayload | null>(null);
  const [letterText, setLetterText] = useState("");
  const [letterError, setLetterError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
  }, []);

  const reversedMonths = [...months].reverse();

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
          tone: "text-leaf",
        }
      : letter.status === "unlocked"
      ? {
          label: t.journey.letterUnlocked,
          sub: t.journey.letterTapToRead,
          tone: "text-leaf",
        }
      : letter.status === "sealed_until_w2"
      ? {
          label: t.journey.letterSealed,
          sub: fmt(t.journey.letterOpensOn, {
            date: formatLongDate(letter.workshop2Date),
          }),
          tone: "text-pending",
        }
      : {
          label: t.journey.letterLocked,
          sub: fmt(t.journey.letterStartsOn, {
            date: formatLongDate(letter.workshop1Date),
          }),
          tone: "text-mud-soft",
        };

  return (
    <div className="px-4 pt-4 pb-6">
      <div className="mb-4 rounded-2xl bg-card border border-line px-3.5 py-2.5 flex items-center justify-between text-[11px] font-medium text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-leaf text-cream font-bold text-[10px]">
            R
          </span>
          {t.journey.legendSaved}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-pending text-cream font-bold text-[10px]">
            R
          </span>
          {t.journey.legendActive}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-cream-dark border border-mud-soft text-mud font-bold text-[9px]">
            1.0
          </span>
          {t.journey.legendMilestone}
        </span>
      </div>

      <div className="relative rounded-3xl bg-gradient-to-b from-[#E8F1DC] via-[#F4EFE2] to-[#EDE2CF] border border-line overflow-hidden py-6 px-3 shadow-[inset_0_0_24px_rgba(107,74,50,0.06)]">
        <svg
          viewBox="0 0 360 1320"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <path
            d="M180 1290 C 90 1240, 270 1160, 180 1090 C 80 1010, 280 940, 180 860 C 80 780, 280 700, 180 620 C 80 540, 280 460, 180 380 C 80 300, 280 220, 180 140 C 120 85, 220 45, 180 10"
            fill="none"
            stroke="#C9B79B"
            strokeWidth="44"
            strokeLinecap="round"
            opacity="0.65"
          />
          <path
            d="M180 1290 C 90 1240, 270 1160, 180 1090 C 80 1010, 280 940, 180 860 C 80 780, 280 700, 180 620 C 80 540, 280 460, 180 380 C 80 300, 280 220, 180 140 C 120 85, 220 45, 180 10"
            fill="none"
            stroke="#6B4A32"
            strokeWidth="30"
            strokeLinecap="round"
            opacity="0.22"
          />
          <path
            d="M180 1290 C 90 1240, 270 1160, 180 1090 C 80 1010, 280 940, 180 860 C 80 780, 280 700, 180 620 C 80 540, 280 460, 180 380 C 80 300, 280 220, 180 140 C 120 85, 220 45, 180 10"
            fill="none"
            stroke="#F7F2E8"
            strokeWidth="22"
            strokeLinecap="round"
          />
          <path
            d="M180 1290 C 90 1240, 270 1160, 180 1090 C 80 1010, 280 940, 180 860 C 80 780, 280 700, 180 620 C 80 540, 280 460, 180 380 C 80 300, 280 220, 180 140 C 120 85, 220 45, 180 10"
            fill="none"
            stroke="#6B4A32"
            strokeWidth="2.5"
            strokeDasharray="6 10"
            strokeLinecap="round"
            opacity="0.45"
          />
        </svg>

        <div className="relative z-10 flex flex-col gap-5">
          {/* TOP MILESTONE: Workshop 2.0 */}
          <div className="relative flex flex-col items-center py-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-leaf-dark mb-1">
              ∞ {t.journey.keepGrowing}
            </span>
            <div className="relative flex items-center justify-center w-full">
              <TreeIllustration
                variant={0}
                className="w-12 h-14 absolute left-3 top-0 opacity-90"
              />
              <div className="h-20 w-20 rounded-full bg-card border-4 border-leaf shadow-md flex flex-col items-center justify-center">
                <span className="font-serif text-xl font-bold text-leaf-dark leading-none">
                  2.0
                </span>
                <span className="text-[9px] font-bold uppercase tracking-wider text-mud-soft mt-0.5">
                  {t.journey.workshopLabel}
                </span>
              </div>
              <TreeIllustration
                variant={1}
                className="w-11 h-13 absolute right-4 top-1 opacity-90"
              />
            </div>
            <p className="mt-2 rounded-full bg-card/90 border border-line px-3 py-0.5 text-[11px] font-semibold text-mud">
              {letter.status === "unlocked"
                ? t.journey.letterUnlockedBanner
                : fmt(t.journey.letterUnlocksBanner, {
                    date: formatLongDate(letter.workshop2Date),
                  })}
            </p>
          </div>

          <div className="flex flex-col gap-4">
            {reversedMonths.map((month, idx) => {
              const isLeft = month.monthNumber % 2 === 1;
              const isCurrent = month.status === "current";
              const isCompleted = month.status === "completed";
              const hasReflections = (month.reflections?.length ?? 0) > 0;
              const showTree = idx % 3 === 1;
              const treeVariant = (idx % 3) as 0 | 1 | 2;
              const monthLabel = fmt(t.journey.monthLabel, {
                n: month.monthNumber,
              });

              const flagClasses =
                isCompleted || hasReflections
                  ? "bg-leaf text-cream border-leaf-dark"
                  : isCurrent
                  ? "bg-pending text-cream border-pending shadow-sm"
                  : "bg-card text-mud-soft border-line";

              const openMonthModal = () =>
                setModal({
                  kind: "reflection",
                  title: `${monthLabel}: ${month.calendarLabel}`,
                  subtitle: fmt(t.journey.completedSlashTotal, {
                    done: month.completedCount,
                    total: month.totalCount,
                  }),
                  note: month.reflectionNote ?? month.reflectionPrompt,
                  status: hasReflections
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
                });

              return (
                <div
                  key={month.monthNumber}
                  className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-h-[62px]"
                >
                  <div className="flex items-center justify-end pr-1">
                    {isLeft ? (
                      <button
                        type="button"
                        onClick={openMonthModal}
                        className="tap-scale group flex items-center gap-2 rounded-2xl bg-card/95 border border-line px-2.5 py-1.5 shadow-xs hover:border-leaf-light cursor-pointer"
                      >
                        <div className="text-right">
                          <p className="text-[11px] font-bold text-mud leading-tight">
                            {monthLabel}
                          </p>
                          <p className="text-[9.5px] text-ink-muted leading-tight">
                            {month.calendarLabel}
                          </p>
                        </div>
                        <span
                          title={t.journey.openFlagTitle}
                          className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-serif text-sm font-bold ${flagClasses}`}
                        >
                          R
                          <span
                            className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-2 w-0.5 ${
                              isCompleted || hasReflections
                                ? "bg-leaf-dark"
                                : isCurrent
                                ? "bg-pending"
                                : "bg-mud-soft/40"
                            }`}
                          />
                        </span>
                      </button>
                    ) : showTree ? (
                      <TreeIllustration
                        variant={treeVariant}
                        className="w-11 h-12 mr-2 opacity-90"
                      />
                    ) : null}
                  </div>

                  <div className="flex items-center justify-center">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-bold shadow-xs ${
                        isCompleted
                          ? "bg-leaf border-card text-cream"
                          : isCurrent
                          ? "bg-pending border-card text-cream ring-4 ring-pending/20"
                          : "bg-cream border-mud-soft/40 text-mud-soft"
                      }`}
                    >
                      {isCompleted ? (
                        <CheckIcon className="h-3.5 w-3.5" />
                      ) : (
                        month.monthNumber
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-start pl-1">
                    {!isLeft ? (
                      <button
                        type="button"
                        onClick={openMonthModal}
                        className="tap-scale group flex items-center gap-2 rounded-2xl bg-card/95 border border-line px-2.5 py-1.5 shadow-xs hover:border-leaf-light cursor-pointer"
                      >
                        <span
                          title={t.journey.openFlagTitle}
                          className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-serif text-sm font-bold ${flagClasses}`}
                        >
                          R
                          <span
                            className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-2 w-0.5 ${
                              isCompleted || hasReflections
                                ? "bg-leaf-dark"
                                : isCurrent
                                ? "bg-pending"
                                : "bg-mud-soft/40"
                            }`}
                          />
                        </span>
                        <div className="text-left">
                          <p className="text-[11px] font-bold text-mud leading-tight">
                            {monthLabel}
                          </p>
                          <p className="text-[9.5px] text-ink-muted leading-tight">
                            {month.calendarLabel}
                          </p>
                        </div>
                      </button>
                    ) : showTree ? (
                      <TreeIllustration
                        variant={treeVariant}
                        className="w-11 h-12 ml-2 opacity-90"
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          {/* WORKSHOP 1.0 + LETTER TO SELF */}
          <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-2 pt-3">
            <div className="flex justify-end pr-2">
              <TreeIllustration variant={2} className="w-12 h-14 opacity-90" />
            </div>

            <div className="h-18 w-18 rounded-full bg-mud text-cream border-4 border-card shadow-md flex flex-col items-center justify-center">
              <span className="font-serif text-lg font-bold leading-none">1.0</span>
              <span className="text-[8.5px] font-semibold uppercase tracking-wider text-cream/85 mt-0.5">
                {t.journey.workshopLabel}
              </span>
            </div>

            <div className="flex justify-start pl-1">
              <button
                type="button"
                onClick={() => {
                  setLetterError(null);
                  setModal({ kind: "letter" });
                }}
                className={`tap-scale rounded-2xl bg-card border px-3 py-2 text-left shadow-xs cursor-pointer ${
                  letter.status === "can_write"
                    ? "border-leaf ring-2 ring-leaf/20"
                    : "border-mud/30 hover:border-mud"
                }`}
              >
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${letterBadge.tone}`}
                >
                  {letter.status !== "can_write" && letter.status !== "unlocked" && (
                    <LockIcon className="h-3 w-3" />
                  )}
                  {letterBadge.label}
                </span>
                <p className="text-[11.5px] font-bold text-mud leading-tight mt-0.5">
                  {t.journey.letterTitle}
                </p>
                <p className="text-[9.5px] text-ink-muted leading-tight">
                  {letterBadge.sub}
                </p>
              </button>
            </div>
          </div>

          {/* START: Pre-workshop node */}
          <div className="relative flex flex-col items-center pt-2 pb-1">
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
              className={`tap-scale flex items-center gap-2.5 rounded-2xl bg-card border-2 px-4 py-2.5 shadow-sm cursor-pointer ${
                preworkshopSummary.status === "completed"
                  ? "border-leaf"
                  : "border-pending"
              }`}
            >
              <span
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-cream ${
                  preworkshopSummary.status === "completed"
                    ? "bg-leaf"
                    : "bg-pending"
                }`}
              >
                <SparkLeafIcon className="h-5 w-5" />
              </span>
              <div className="text-left">
                <p className="font-serif text-sm font-bold text-mud leading-tight">
                  {t.journey.preworkshopTitle}
                </p>
                <p
                  className={`text-[11px] font-semibold ${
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
      </div>

      {/* Anchor for opening Journey scrolled to the start (bottom) */}
      <div ref={bottomRef} className="h-1" aria-hidden="true" />

      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45"
          role="dialog"
          aria-modal="true"
          onClick={() => !isPending && setModal(null)}
        >
          <div
            className="w-full max-w-[430px] max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-card border-t border-line p-5 pb-8 shadow-2xl space-y-4"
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
                            date: formatLongDate(letter.workshop2Date),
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
                        date: formatLongDate(letter.workshop2Date),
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
                    date: formatLongDate(letter.workshop2Date),
                  })}
                </div>
              ) : (
                <div className="rounded-2xl bg-cream border border-line p-4 text-sm leading-relaxed text-ink-muted">
                  {fmt(t.journey.letterLockedBody, {
                    date: formatLongDate(letter.workshop1Date),
                  })}
                </div>
              )
            ) : modal.entries && modal.entries.length > 0 ? (
              <div className="space-y-2.5">
                {modal.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-2xl bg-cream border border-line p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-leaf-dark">
                        {t.common.resourceTypes[entry.type]} • +{entry.points}{" "}
                        {t.common.pts}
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
            ) : (
              <div className="rounded-2xl bg-cream border border-line p-4">
                <p className="text-sm leading-relaxed text-ink">{modal.note}</p>
              </div>
            )}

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
