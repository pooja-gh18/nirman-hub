"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  CalendarIcon,
  ChevronLeftIcon,
  CommunityIcon,
  HomeIcon,
  JourneyIcon,
  PhotosIcon,
  SettingsIcon,
} from "@/components/Icons";
import { LanguageProvider, useLanguage } from "@/components/LanguageProvider";
import type { LanguageCode } from "@/types/nirman";

export type AppShellPageKey =
  | "calendar"
  | "journey"
  | "photos"
  | "community"
  | "settings"
  | "privacy"
  | "help"
  | "notifications";

interface AppShellProps {
  children: ReactNode;
  pageKey?: AppShellPageKey;
  title?: string;
  subtitle?: string;
  showHeader?: boolean;
  backHref?: string;
  hideBottomNav?: boolean;
  language?: LanguageCode;
  fullBleed?: boolean;
}

function AppShellInner({
  children,
  pageKey,
  title,
  subtitle,
  showHeader = true,
  backHref,
  hideBottomNav = false,
  fullBleed = false,
}: Omit<AppShellProps, "language">) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const isCommunityActive = pathname.startsWith("/community");

  const resolvedTitle = (() => {
    if (pageKey === "calendar") return t.calendar.pageTitle;
    if (pageKey === "journey") return t.journey.pageTitle;
    if (pageKey === "photos") return t.photos.pageTitle;
    if (pageKey === "community") return t.community.pageTitle;
    if (pageKey === "settings") return t.settings.pageTitle;
    if (pageKey === "privacy") return t.privacy.pageTitle;
    if (pageKey === "help") return t.help.pageTitle;
    if (pageKey === "notifications") return t.notifications.title;
    return title ?? t.common.brand;
  })();

  const resolvedSubtitle = (() => {
    if (pageKey === "calendar") return t.calendar.pageSubtitle;
    if (pageKey === "journey") return t.journey.pageSubtitle;
    if (pageKey === "photos") return t.photos.pageSubtitle;
    if (pageKey === "community") return t.community.pageSubtitle;
    if (pageKey === "settings") return t.settings.pageSubtitle;
    if (pageKey === "privacy") return t.privacy.pageSubtitle;
    if (pageKey === "help") return t.help.pageSubtitle;
    if (pageKey === "notifications") return undefined;
    return subtitle;
  })();

  const navItems = [
    { href: "/", label: t.nav.home, Icon: HomeIcon },
    { href: "/calendar", label: t.nav.calendar, Icon: CalendarIcon },
    { href: "/journey", label: t.nav.journey, Icon: JourneyIcon },
    { href: "/photos", label: t.nav.photos, Icon: PhotosIcon },
    { href: "/settings", label: t.nav.settings, Icon: SettingsIcon },
  ];

  const sidebarItems = [
    { href: "/", label: t.nav.home, Icon: HomeIcon },
    { href: "/calendar", label: t.nav.calendar, Icon: CalendarIcon },
    { href: "/journey", label: t.nav.journey, Icon: JourneyIcon },
    { href: "/photos", label: t.nav.photos, Icon: PhotosIcon },
    { href: "/community", label: t.nav.community, Icon: CommunityIcon },
    { href: "/settings", label: t.nav.settings, Icon: SettingsIcon },
  ];

  return (
    <div className="min-h-dvh w-full bg-cream-dark flex justify-center lg:justify-start overflow-x-clip">
      {/* Laptop Left Sidebar (replaces bottom tabs on >= 1024px) */}
      <aside
        aria-label={t.nav.mainAriaLabel}
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-dvh bg-card border-r border-line px-4 py-6 z-40"
      >
        <Link href="/" className="flex items-center gap-2.5 px-2 mb-8">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white border border-line/80 shadow-xs overflow-hidden p-0.5">
            <Image
              src="/plant-logo.png"
              alt={t.common.brand}
              width={40}
              height={40}
              className="h-full w-full object-contain"
              priority
            />
          </span>
          <div className="min-w-0">
            <p className="font-serif text-lg font-bold text-mud leading-tight truncate">
              {t.common.brand}
            </p>
            <p className="text-[11px] font-medium text-leaf truncate">
              {t.common.youthSubtitle}
            </p>
          </div>
        </Link>

        <nav className="flex-1 space-y-1">
          {sidebarItems.map(({ href, label, Icon }) => {
            const isActive =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`tap-scale flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm transition-colors ${
                  isActive
                    ? "bg-leaf-pale text-leaf-dark font-bold"
                    : "text-ink-muted font-medium hover:bg-cream hover:text-mud"
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${isActive ? "stroke-[2.2]" : ""}`} />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>

        <p className="px-2 pt-4 border-t border-line/70 text-[11px] text-mud-soft">
          {t.common.brand}
        </p>
      </aside>

      {/* Main Content Frame */}
      <div className="nirman-surface relative w-full max-w-[430px] md:max-w-none flex-1 min-w-0 min-h-dvh flex flex-col shadow-[0_0_40px_rgba(107,74,50,0.14)] md:shadow-none">
        {showHeader && (
          <header className="sticky top-0 z-30 flex items-center justify-between px-4 md:px-6 lg:px-8 py-3 bg-cream/92 backdrop-blur-md border-b border-line/80">
            <div className="flex items-center gap-2.5 min-w-0">
              {backHref ? (
                <Link
                  href={backHref}
                  aria-label={t.common.goBack}
                  className="tap-scale inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card border border-line text-mud hover:bg-leaf-pale"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </Link>
              ) : (
                <span className="inline-flex lg:hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white border border-line/80 overflow-hidden p-0.5">
                  <Image
                    src="/plant-logo.png"
                    alt={t.common.brand}
                    width={32}
                    height={32}
                    className="h-full w-full object-contain"
                    priority
                  />
                </span>
              )}
              <div className="min-w-0">
                <h1 className="font-serif text-[17px] lg:text-xl font-semibold leading-tight text-mud truncate">
                  {resolvedTitle}
                </h1>
                {resolvedSubtitle && (
                  <p className="text-[11px] lg:text-xs font-medium text-ink-muted truncate">
                    {resolvedSubtitle}
                  </p>
                )}
              </div>
            </div>

            <Link
              href="/community"
              aria-label={t.nav.community}
              title={t.nav.communityComingSoon}
              className={`tap-scale inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors ${
                isCommunityActive
                  ? "bg-leaf text-cream border-leaf"
                  : "bg-card text-mud border-line hover:bg-leaf-pale"
              }`}
            >
              <CommunityIcon className="h-5 w-5" />
            </Link>
          </header>
        )}

        <main
          className={`flex-1 min-w-0 ${
            fullBleed ? "" : hideBottomNav ? "" : "pb-24 lg:pb-8"
          }`}
        >
          {children}
        </main>

        {/* Phone & Tablet Bottom Tabs (hidden on laptop >= 1024px) */}
        {!hideBottomNav && (
          <nav
            aria-label={t.nav.mainAriaLabel}
            className="lg:hidden fixed bottom-0 left-1/2 -translate-x-1/2 z-40 w-full max-w-[430px] md:max-w-none bg-card/95 backdrop-blur-md border-t border-line px-2 md:px-6 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
          >
            <ul className="grid grid-cols-5 gap-1">
              {navItems.map(({ href, label, Icon }) => {
                const isActive =
                  href === "/" ? pathname === "/" : pathname.startsWith(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      className={`tap-scale flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition-colors ${
                        isActive
                          ? "bg-leaf-pale text-leaf-dark"
                          : "text-ink-muted hover:text-mud"
                      }`}
                    >
                      <Icon className={`h-5 w-5 ${isActive ? "stroke-[2.2]" : ""}`} />
                      <span
                        className={`text-[10.5px] leading-tight ${
                          isActive ? "font-bold text-leaf-dark" : "font-medium"
                        }`}
                      >
                        {label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}

export function AppShell({ language = "en", ...rest }: AppShellProps) {
  return (
    <LanguageProvider initialLanguage={language}>
      <AppShellInner {...rest} />
    </LanguageProvider>
  );
}
