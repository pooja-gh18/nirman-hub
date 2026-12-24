import Link from "next/link";
import {
  ChevronRightIcon,
  GlobeIcon,
  LockIcon,
  LogoutIcon,
  PhoneIcon,
  SparkLeafIcon,
} from "@/components/Icons";
import { LANGUAGE_OPTIONS } from "@/lib/dummy-data";
import type { YouthProfile } from "@/types/nirman";

interface SettingsViewProps {
  profile: YouthProfile;
}

export function SettingsView({ profile }: SettingsViewProps) {
  const langLabel =
    LANGUAGE_OPTIONS.find((l) => l.code === profile.language)?.label ?? "English";

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Profile Card */}
      <div className="rounded-3xl bg-card border border-line p-4 flex items-center gap-3.5">
        <div className="h-14 w-14 shrink-0 rounded-full p-0.5 bg-gradient-to-br from-leaf-light to-leaf">
          <div className="h-full w-full rounded-full bg-cream flex items-center justify-center">
            <span className="font-serif text-lg font-bold text-mud">
              {profile.avatarInitials}
            </span>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-serif text-lg font-bold text-mud truncate">
            {profile.name}
          </h2>
          <p className="text-xs font-medium text-leaf">{profile.subtitle}</p>
          <p className="text-[11px] text-ink-muted truncate mt-0.5">
            {profile.batchName} • {profile.email}
          </p>
        </div>
      </div>

      {/* Account Settings List */}
      <section className="rounded-3xl bg-card border border-line divide-y divide-line/80 overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <span className="flex items-center gap-3 text-sm font-medium text-ink">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-leaf-pale text-leaf-dark">
              <PhoneIcon className="h-4 w-4" />
            </span>
            Phone
          </span>
          <span className="text-xs font-semibold text-ink-muted">
            {profile.phone}
          </span>
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <span className="flex items-center gap-3 text-sm font-medium text-ink">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-leaf-pale text-leaf-dark">
              <GlobeIcon className="h-4 w-4" />
            </span>
            Language
          </span>
          <span className="text-xs font-semibold text-ink-muted">
            {langLabel}
          </span>
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <span className="flex items-center gap-3 text-sm font-medium text-ink">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cream text-mud">
              <LockIcon className="h-4 w-4" />
            </span>
            Privacy &amp; Data
          </span>
          <span className="rounded-full bg-cream-dark px-2 py-0.5 text-[10px] font-semibold text-mud-soft">
            RLS in Stage 2
          </span>
        </div>
      </section>

      {/* Handy Stage 1 screen switcher so beginners can preview Login & Setup */}
      <section className="rounded-3xl bg-card border border-line overflow-hidden divide-y divide-line/80">
        <p className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.1em] text-mud-soft bg-cream/60">
          Stage 1 Screen Previews
        </p>
        <Link
          href="/login"
          className="tap-scale px-4 py-3 flex items-center justify-between text-sm font-medium text-mud hover:bg-cream"
        >
          <span className="flex items-center gap-2.5">
            <SparkLeafIcon className="h-4 w-4 text-leaf" />
            Preview Login screen
          </span>
          <ChevronRightIcon className="h-4 w-4 text-mud-soft" />
        </Link>
        <Link
          href="/setup"
          className="tap-scale px-4 py-3 flex items-center justify-between text-sm font-medium text-mud hover:bg-cream"
        >
          <span className="flex items-center gap-2.5">
            <SparkLeafIcon className="h-4 w-4 text-leaf" />
            Preview Setup screen
          </span>
          <ChevronRightIcon className="h-4 w-4 text-mud-soft" />
        </Link>
      </section>

      {/* Logout Button */}
      <Link
        href="/login"
        className="tap-scale w-full flex items-center justify-center gap-2 rounded-2xl bg-card border-2 border-mud/30 py-3.5 text-sm font-bold text-mud hover:bg-pending-soft hover:border-pending hover:text-mud-dark"
      >
        <LogoutIcon className="h-4.5 w-4.5" />
        Logout
      </Link>

      <p className="text-center text-[11px] text-mud-soft">
        NIRMAN - Youth for Purposeful Life • Stage 1
      </p>
    </div>
  );
}
