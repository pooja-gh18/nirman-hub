"use client";

import Link from "next/link";
import { CommunityIcon, LeafSprig } from "@/components/Icons";
import { useLanguage } from "@/components/LanguageProvider";

export function ComingSoonView() {
  const { t } = useLanguage();

  return (
    <div className="px-4 py-6 space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-card border border-line p-6 text-center shadow-[0_6px_22px_rgba(107,74,50,0.06)]">
        <LeafSprig className="pointer-events-none mx-auto mb-2 w-20 h-9 text-leaf-light" />

        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-leaf-pale text-leaf-dark ring-4 ring-leaf-light/30">
          <CommunityIcon className="h-7 w-7" />
        </span>

        <span className="mt-4 inline-block rounded-full bg-pending-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-pending">
          {t.community.comingSoonBadge}
        </span>

        <h2 className="mt-2 font-serif text-2xl font-bold text-mud">
          {t.community.heading}
        </h2>

        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          {t.community.body}
        </p>

        <Link
          href="/"
          className="tap-scale mt-5 inline-flex items-center justify-center rounded-2xl bg-leaf px-6 py-3 text-sm font-bold text-cream hover:bg-leaf-dark"
        >
          {t.community.backHome}
        </Link>
      </div>
    </div>
  );
}
