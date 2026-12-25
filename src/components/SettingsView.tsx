import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { DesertRoseAvatar } from "@/components/DesertRoseAvatar";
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
  avatarUrl?: string | null;
  supabaseConfigured: boolean;
}

export function SettingsView({
  profile,
  avatarUrl,
  supabaseConfigured,
}: SettingsViewProps) {
  const langLabel =
    LANGUAGE_OPTIONS.find((l) => l.code === profile.language)?.label ?? "English";

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Profile Card */}
      <div className="rounded-3xl bg-card border border-line p-4 flex items-center gap-3.5">
        <DesertRoseAvatar
          avatarUrl={avatarUrl}
          initials={profile.avatarInitials}
          alt={profile.name}
          size="md"
          showLeafBadge={false}
        />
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
            {profile.phone || "Not set"}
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
            Role
          </span>
          <span className="rounded-full bg-leaf-pale px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-leaf-dark">
            {profile.role}
          </span>
        </div>

        <Link
          href="/setup"
          className="tap-scale px-4 py-3 flex items-center justify-between text-sm font-medium text-mud hover:bg-cream"
        >
          <span className="flex items-center gap-2.5">
            <SparkLeafIcon className="h-4 w-4 text-leaf" />
            Edit profile setup
          </span>
          <ChevronRightIcon className="h-4 w-4 text-mud-soft" />
        </Link>

        {profile.role === "admin" && (
          <Link
            href="/admin"
            className="tap-scale px-4 py-3 flex items-center justify-between text-sm font-bold text-leaf-dark bg-leaf-pale/45 hover:bg-leaf-pale"
          >
            <span className="flex items-center gap-2.5">
              <LockIcon className="h-4 w-4 text-leaf" />
              Admin Dashboard
            </span>
            <ChevronRightIcon className="h-4 w-4 text-leaf" />
          </Link>
        )}
      </section>

      {!supabaseConfigured && (
        <div className="rounded-2xl bg-pending-soft border border-pending/40 px-4 py-3 text-xs text-mud leading-relaxed">
          Supabase keys are not configured yet. Add them to{" "}
          <code className="font-mono">.env.local</code> to enable real Google login.
        </div>
      )}

      {/* Logout Button */}
      <form action={signOutAction}>
        <button
          type="submit"
          className="tap-scale w-full flex items-center justify-center gap-2 rounded-2xl bg-card border-2 border-mud/30 py-3.5 text-sm font-bold text-mud hover:bg-pending-soft hover:border-pending hover:text-mud-dark cursor-pointer"
        >
          <LogoutIcon className="h-4.5 w-4.5" />
          Logout
        </button>
      </form>

      <p className="text-center text-[11px] text-mud-soft">
        NIRMAN - Youth for Purposeful Life • Stage 2
      </p>
    </div>
  );
}
