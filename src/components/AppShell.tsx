"use client";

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
  SparkLeafIcon,
} from "@/components/Icons";

interface AppShellProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  showHeader?: boolean;
  backHref?: string;
  hideBottomNav?: boolean;
}

const NAV_ITEMS = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/calendar", label: "Calendar", Icon: CalendarIcon },
  { href: "/journey", label: "Journey", Icon: JourneyIcon },
  { href: "/photos", label: "Photos", Icon: PhotosIcon },
  { href: "/settings", label: "Settings", Icon: SettingsIcon },
];

export function AppShell({
  children,
  title = "NIRMAN",
  subtitle,
  showHeader = true,
  backHref,
  hideBottomNav = false,
}: AppShellProps) {
  const pathname = usePathname();
  const isCommunityActive = pathname === "/community";

  return (
    <div className="min-h-dvh w-full bg-cream-dark flex justify-center">
      <div className="nirman-surface relative w-full max-w-[430px] min-h-dvh flex flex-col shadow-[0_0_40px_rgba(107,74,50,0.14)]">
        {showHeader && (
          <header className="sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-cream/92 backdrop-blur-md border-b border-line/80">
            <div className="flex items-center gap-2.5 min-w-0">
              {backHref ? (
                <Link
                  href={backHref}
                  aria-label="Go back"
                  className="tap-scale inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card border border-line text-mud hover:bg-leaf-pale"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </Link>
              ) : (
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-leaf text-cream">
                  <SparkLeafIcon className="h-4.5 w-4.5" />
                </span>
              )}
              <div className="min-w-0">
                <h1 className="font-serif text-[17px] font-semibold leading-tight text-mud truncate">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-[11px] font-medium text-ink-muted truncate">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <Link
              href="/community"
              aria-label="Community"
              title="Community (Coming Soon)"
              className={`tap-scale inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors ${
                isCommunityActive
                  ? "bg-leaf text-cream border-leaf"
                  : "bg-card text-mud border-line hover:bg-leaf-pale"
              }`}
            >
              <CommunityIcon className="h-5 w-5" />
            </Link>
          </header>
        )}

        <main className={`flex-1 ${hideBottomNav ? "" : "pb-24"}`}>{children}</main>

        {!hideBottomNav && (
          <nav
            aria-label="Main navigation"
            className="fixed bottom-0 left-1/2 -translate-x-1/2 z-40 w-full max-w-[430px] bg-card/95 backdrop-blur-md border-t border-line px-2 pt-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
          >
            <ul className="grid grid-cols-5 gap-1">
              {NAV_ITEMS.map(({ href, label, Icon }) => {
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
