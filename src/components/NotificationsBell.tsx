"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getNotificationsSummaryAction } from "@/app/actions/notifications";
import { BellIcon } from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";

interface NotificationsBellProps {
  initialUnreadCount: number;
  isDemoData?: boolean;
}

export function NotificationsBell({
  initialUnreadCount,
  isDemoData = false,
}: NotificationsBellProps) {
  const { t } = useLanguage();
  const [unreadCount, setUnreadCount] = useState<number>(initialUnreadCount);

  const refresh = useCallback(async () => {
    if (isDemoData) return;
    try {
      const res = await getNotificationsSummaryAction(1);
      if (res.ok) {
        setUnreadCount(res.unreadCount);
      }
    } catch {
      // ignore transient network errors during background refresh
    }
  }, [isDemoData]);

  // Refresh unread count when returning to Home or switching back to the tab
  useEffect(() => {
    if (isDemoData) return;

    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);

    const onFocus = () => {
      void refresh();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refresh();
      }
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isDemoData, refresh]);

  const badgeText = unreadCount > 9 ? "9+" : String(unreadCount);

  return (
    <Link
      href="/notifications"
      aria-label={t.notifications.ariaLabel}
      title={t.notifications.title}
      className="tap-scale relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-cream/95 text-mud shadow-sm border border-line/70 hover:bg-leaf-pale"
    >
      <BellIcon className="h-5 w-5" />
      {unreadCount > 0 && (
        <span
          aria-label={`${unreadCount} unread`}
          className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-pending text-cream text-[10px] font-bold flex items-center justify-center ring-2 ring-cream"
        >
          {badgeText}
        </span>
      )}
    </Link>
  );
}
