"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { signOutAction } from "@/app/actions/auth";
import {
  setProfileMediaAction,
  updateProfileSettingsAction,
} from "@/app/actions/settings";
import { DesertRoseAvatar } from "@/components/DesertRoseAvatar";
import {
  ChevronRightIcon,
  GlobeIcon,
  LockIcon,
  LogoutIcon,
  PhoneIcon,
  PhotosIcon,
  SparkLeafIcon,
  TrashIcon,
} from "@/components/Icons";
import { LANGUAGE_OPTIONS } from "@/lib/dummy-data";
import { compressImageForUpload } from "@/lib/image-compress";
import { createClient } from "@/lib/supabase/client";
import type { LanguageCode, YouthProfile } from "@/types/nirman";

interface SettingsViewProps {
  profile: YouthProfile;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  supabaseConfigured: boolean;
}

export function SettingsView({
  profile,
  avatarUrl,
  bannerUrl,
  supabaseConfigured,
}: SettingsViewProps) {
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  const [isPending, startTransition] = useTransition();
  const [fullName, setFullName] = useState(profile.name);
  const [language, setLanguage] = useState<LanguageCode>(profile.language);
  const [uploadingKind, setUploadingKind] = useState<"avatar" | "banner" | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const busy = isPending || uploadingKind !== null;

  function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateProfileSettingsAction({
        fullName,
        language,
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Could not save settings." });
        return;
      }
      setFeedback({ type: "ok", text: "Profile settings saved." });
      router.refresh();
    });
  }

  async function handleUploadMedia(
    kind: "avatar" | "banner",
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!supabaseConfigured) {
      setFeedback({
        type: "err",
        text: "Supabase is not configured yet.",
      });
      return;
    }

    setFeedback(null);
    setUploadingKind(kind);

    try {
      const compressed = await compressImageForUpload(file);
      const fileName = `${kind}-${crypto.randomUUID()}.jpg`;
      const storagePath = `${profile.id}/${fileName}`;

      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("profile-media")
        .upload(storagePath, compressed, {
          contentType: "image/jpeg",
          upsert: false,
        });

      if (uploadError) {
        setFeedback({
          type: "err",
          text: uploadError.message || "Could not upload image.",
        });
        return;
      }

      const saved = await setProfileMediaAction({
        kind,
        storagePath,
      });

      if (!saved.ok) {
        setFeedback({
          type: "err",
          text: saved.error ?? "Could not save image.",
        });
        return;
      }

      setFeedback({
        type: "ok",
        text:
          kind === "avatar"
            ? "Profile picture updated!"
            : "Banner image updated!",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error ? err.message : "Could not process this image.",
      });
    } finally {
      setUploadingKind(null);
      if (kind === "avatar" && avatarInputRef.current) {
        avatarInputRef.current.value = "";
      }
      if (kind === "banner" && bannerInputRef.current) {
        bannerInputRef.current.value = "";
      }
    }
  }

  function handleRemoveMedia(kind: "avatar" | "banner") {
    setFeedback(null);
    startTransition(async () => {
      const res = await setProfileMediaAction({
        kind,
        storagePath: null,
      });
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: res.error ?? "Could not remove image.",
        });
        return;
      }
      setFeedback({
        type: "ok",
        text:
          kind === "avatar"
            ? "Profile picture restored to default."
            : "Banner restored to default campus image.",
      });
      router.refresh();
    });
  }

  return (
    <div className="px-4 py-4 space-y-4">
      {feedback && (
        <div
          className={`rounded-2xl border px-3.5 py-2.5 text-xs font-semibold ${
            feedback.type === "ok"
              ? "bg-leaf-pale border-leaf-light text-leaf-dark"
              : "bg-pending-soft border-pending/40 text-pending"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Profile Picture & Banner Media Card */}
      <section className="rounded-3xl bg-card border border-line overflow-hidden shadow-[0_6px_22px_rgba(107,74,50,0.06)]">
        {/* Banner Preview */}
        <div className="relative h-28 w-full bg-mud overflow-hidden">
          {bannerUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={bannerUrl}
              alt="Your banner"
              className="h-full w-full object-cover"
            />
          ) : (
            <Image
              src="/campus.jpg"
              alt="Default NIRMAN campus banner"
              fill
              sizes="430px"
              className="object-cover"
            />
          )}
          <div className="absolute inset-0 bg-black/25" />

          <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
            <input
              ref={bannerInputRef}
              id="settings-banner-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => handleUploadMedia("banner", e)}
              disabled={busy}
              className="hidden"
            />
            <label
              htmlFor="settings-banner-upload"
              className={`tap-scale inline-flex items-center gap-1 rounded-full bg-cream/95 px-2.5 py-1 text-[11px] font-bold text-mud shadow-sm cursor-pointer ${
                busy ? "opacity-60 pointer-events-none" : ""
              }`}
            >
              <PhotosIcon className="h-3.5 w-3.5 text-leaf" />
              {uploadingKind === "banner"
                ? "Uploading..."
                : bannerUrl
                ? "Change Banner"
                : "Upload Banner"}
            </label>
            {bannerUrl && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRemoveMedia("banner")}
                aria-label="Remove banner"
                title="Restore default banner"
                className="tap-scale inline-flex h-6.5 w-6.5 items-center justify-center rounded-full bg-cream/95 text-mud shadow-sm hover:bg-pending-soft hover:text-pending cursor-pointer disabled:opacity-60"
              >
                <TrashIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Profile Picture with Desert Rose Flower Frame */}
        <div className="px-4 pt-3 pb-4 flex items-center gap-3.5">
          <DesertRoseAvatar
            avatarUrl={avatarUrl}
            initials={profile.avatarInitials}
            alt={profile.name}
            size="md"
            showLeafBadge={false}
          />
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-base font-bold text-mud truncate">
              {profile.name}
            </h2>
            <p className="text-[11px] text-ink-muted truncate">
              {profile.batchName} • {profile.email}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <input
                ref={avatarInputRef}
                id="settings-avatar-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleUploadMedia("avatar", e)}
                disabled={busy}
                className="hidden"
              />
              <label
                htmlFor="settings-avatar-upload"
                className={`tap-scale inline-flex items-center gap-1 rounded-full bg-leaf-pale border border-leaf-light px-2.5 py-1 text-[11px] font-bold text-leaf-dark cursor-pointer ${
                  busy ? "opacity-60 pointer-events-none" : ""
                }`}
              >
                {uploadingKind === "avatar"
                  ? "Uploading..."
                  : avatarUrl
                  ? "Change Photo"
                  : "Upload Photo"}
              </label>
              {avatarUrl && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRemoveMedia("avatar")}
                  className="tap-scale inline-flex items-center gap-1 rounded-full bg-cream border border-line px-2.5 py-1 text-[11px] font-semibold text-mud hover:bg-pending-soft hover:text-pending cursor-pointer disabled:opacity-60"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
        <p className="px-4 pb-3 text-[10.5px] text-ink-muted">
          Images are compressed automatically (max 5 MB). Removing restores the default.
        </p>
      </section>

      {/* Edit Name & Language Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-3xl bg-card border border-line p-4 space-y-4"
      >
        <div>
          <label
            htmlFor="settings-name"
            className="block text-xs font-bold uppercase tracking-wider text-mud-soft mb-1.5"
          >
            Display Name
          </label>
          <input
            id="settings-name"
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-2xl bg-cream border border-line px-3.5 py-2.5 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
          />
        </div>

        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mud-soft mb-1.5">
            <GlobeIcon className="h-3.5 w-3.5" />
            Language Preference
          </p>
          <div className="grid grid-cols-3 gap-2">
            {LANGUAGE_OPTIONS.map((opt) => {
              const isSelected = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`tap-scale rounded-2xl border px-2 py-2.5 text-center transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-leaf text-cream border-leaf shadow-xs"
                      : "bg-cream text-mud border-line hover:border-leaf-light"
                  }`}
                >
                  <span className="block text-xs font-bold leading-tight">
                    {opt.label}
                  </span>
                  <span
                    className={`block text-[10.5px] mt-0.5 ${
                      isSelected ? "text-leaf-pale" : "text-ink-muted"
                    }`}
                  >
                    {opt.native}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[10.5px] text-ink-muted">
            Saves your preference now; app translation will be added next.
          </p>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="tap-scale w-full rounded-2xl bg-leaf hover:bg-leaf-dark py-3 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
        >
          {isPending ? "Saving..." : "Save Changes"}
        </button>
      </form>

      {/* Read-only Info & Links */}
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
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cream text-mud">
              <LockIcon className="h-4 w-4" />
            </span>
            Batch
          </span>
          <span className="text-xs font-semibold text-ink-muted">
            {profile.batchName}
          </span>
        </div>

        <Link
          href="/settings/privacy"
          className="tap-scale px-4 py-3 flex items-center justify-between text-sm font-medium text-mud hover:bg-cream"
        >
          <span className="flex items-center gap-2.5">
            <LockIcon className="h-4 w-4 text-leaf" />
            Privacy Policy
          </span>
          <ChevronRightIcon className="h-4 w-4 text-mud-soft" />
        </Link>

        <Link
          href="/settings/help"
          className="tap-scale px-4 py-3 flex items-center justify-between text-sm font-medium text-mud hover:bg-cream"
        >
          <span className="flex items-center gap-2.5">
            <SparkLeafIcon className="h-4 w-4 text-leaf" />
            Help &amp; Support
          </span>
          <ChevronRightIcon className="h-4 w-4 text-mud-soft" />
        </Link>
      </section>

      {!supabaseConfigured && (
        <div className="rounded-2xl bg-pending-soft border border-pending/40 px-4 py-3 text-xs text-mud leading-relaxed">
          Supabase keys are not configured yet. Add them to{" "}
          <code className="font-mono">.env.local</code> to save changes.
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
        NIRMAN - Youth for Purposeful Life
      </p>
    </div>
  );
}
