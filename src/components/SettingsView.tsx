"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { signOutAction } from "@/app/actions/auth";
import {
  setProfileMediaAction,
  updateLanguageOnlyAction,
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
import { useLanguage } from "@/components/LanguageProvider";
import { LANGUAGE_OPTIONS } from "@/lib/dummy-data";
import { compressImageForUpload } from "@/lib/image-compress";
import {
  PURPOSE_MAX_CHARS,
  PURPOSE_MAX_WORDS,
  countPurposeWords,
} from "@/lib/purpose";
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
  const { language, t, setLanguage } = useLanguage();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  const [isPending, startTransition] = useTransition();
  const nameParts = profile.name.trim().replace(/\s+/g, " ").split(" ").filter(Boolean);
  const [firstName, setFirstName] = useState(
    profile.firstName ?? nameParts[0] ?? ""
  );
  const [lastName, setLastName] = useState(
    profile.lastName ?? (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "")
  );
  const [purpose, setPurpose] = useState(profile.purpose ?? "");
  const purposeWordCount = countPurposeWords(purpose);
  const purposeOverLimit =
    purposeWordCount > PURPOSE_MAX_WORDS || purpose.trim().length > PURPOSE_MAX_CHARS;
  const [uploadingKind, setUploadingKind] = useState<"avatar" | "banner" | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const busy = isPending || uploadingKind !== null;

  function handleLanguageSelect(nextLang: LanguageCode) {
    if (nextLang === language) return;
    setFeedback(null);
    // Update UI & device cookie immediately!
    setLanguage(nextLang);
    startTransition(async () => {
      const res = await updateLanguageOnlyAction(nextLang);
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? t.settings.errorSaveSettings });
        return;
      }
      router.refresh();
    });
  }

  function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    if (purposeWordCount > PURPOSE_MAX_WORDS) {
      setFeedback({ type: "err", text: t.settings.errorPurposeTooManyWords });
      return;
    }
    if (purpose.trim().length > PURPOSE_MAX_CHARS) {
      setFeedback({ type: "err", text: t.settings.errorPurposeTooLong });
      return;
    }
    startTransition(async () => {
      const res = await updateProfileSettingsAction({
        firstName,
        lastName,
        language,
        purpose,
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? t.settings.errorSaveSettings });
        return;
      }
      setFeedback({ type: "ok", text: t.settings.savedProfileMsg });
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
      setFeedback({ type: "err", text: t.settings.missingEnvNotice });
      return;
    }

    setFeedback(null);
    setUploadingKind(kind);

    try {
      const compressed = await compressImageForUpload(file, kind);
      const fileName = `${kind}-${crypto.randomUUID()}.webp`;
      const storagePath = `${profile.id}/${fileName}`;

      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("profile-media")
        .upload(storagePath, compressed, {
          contentType: "image/webp",
          upsert: false,
        });

      if (uploadError) {
        setFeedback({
          type: "err",
          text: uploadError.message || t.settings.errorUpdateImage,
        });
        return;
      }

      const saved = await setProfileMediaAction({
        kind,
        storagePath,
        fileSize: compressed.size,
      });

      if (!saved.ok) {
        setFeedback({
          type: "err",
          text: saved.error ?? t.settings.errorUpdateImage,
        });
        return;
      }

      setFeedback({
        type: "ok",
        text:
          kind === "avatar"
            ? t.settings.updatedAvatarMsg
            : t.settings.updatedBannerMsg,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "err",
        text:
          err instanceof Error ? err.message : t.settings.errorProcessImage,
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
          text: res.error ?? t.settings.errorRemoveImage,
        });
        return;
      }
      setFeedback({
        type: "ok",
        text:
          kind === "avatar"
            ? t.settings.removedAvatarMsg
            : t.settings.removedBannerMsg,
      });
      router.refresh();
    });
  }

  return (
    <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-4">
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

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-6 items-start">
      {/* Left column on tablet/laptop: Profile Picture & Banner Media Card */}
      <section className="md:col-span-5 rounded-3xl bg-card border border-line overflow-hidden shadow-[0_6px_22px_rgba(107,74,50,0.06)]">
        <div className="relative h-28 md:h-40 lg:h-44 w-full bg-mud overflow-hidden">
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
              sizes="(max-width: 767px) 100vw, 45vw"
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
                ? t.settings.uploading
                : bannerUrl
                ? t.settings.changeBanner
                : t.settings.uploadBanner}
            </label>
            {bannerUrl && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRemoveMedia("banner")}
                aria-label={t.settings.removeBanner}
                title={t.settings.removeBanner}
                className="tap-scale inline-flex h-6.5 w-6.5 items-center justify-center rounded-full bg-cream/95 text-mud shadow-sm hover:bg-pending-soft hover:text-pending cursor-pointer disabled:opacity-60"
              >
                <TrashIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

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
                  ? t.settings.uploading
                  : avatarUrl
                  ? t.settings.changePhoto
                  : t.settings.uploadPhoto}
              </label>
              {avatarUrl && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRemoveMedia("avatar")}
                  className="tap-scale inline-flex items-center gap-1 rounded-full bg-cream border border-line px-2.5 py-1 text-[11px] font-semibold text-mud hover:bg-pending-soft hover:text-pending cursor-pointer disabled:opacity-60"
                >
                  {t.common.remove}
                </button>
              )}
            </div>
          </div>
        </div>
        <p className="px-4 pb-3 text-[10.5px] text-ink-muted">
          {t.settings.mediaHint}
        </p>
      </section>

      {/* Right column on tablet/laptop: Name, Language, Contact, Links & Logout */}
      <div className="md:col-span-7 space-y-4">
      {/* Edit Name & Language Form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-3xl bg-card border border-line p-4 lg:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="settings-first-name"
              className="block text-xs font-bold uppercase tracking-wider text-mud-soft mb-1.5"
            >
              {t.signup.firstNameLabel}
            </label>
            <input
              id="settings-first-name"
              type="text"
              required
              maxLength={40}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder={t.signup.firstNamePlaceholder}
              className="w-full rounded-2xl bg-cream border border-line px-3.5 py-2.5 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </div>
          <div>
            <label
              htmlFor="settings-last-name"
              className="block text-xs font-bold uppercase tracking-wider text-mud-soft mb-1.5"
            >
              {t.signup.lastNameLabel}
            </label>
            <input
              id="settings-last-name"
              type="text"
              required
              maxLength={40}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder={t.signup.lastNamePlaceholder}
              className="w-full rounded-2xl bg-cream border border-line px-3.5 py-2.5 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="settings-purpose"
              className="text-xs font-bold uppercase tracking-wider text-mud-soft"
            >
              {t.settings.myPurposeLabel}
            </label>
            <span
              className={`text-[11px] font-semibold ${
                purposeOverLimit ? "text-pending" : "text-ink-muted"
              }`}
            >
              {t.settings.purposeWordCounter.replace(
                "{count}",
                String(purposeWordCount)
              )}
            </span>
          </div>
          <input
            id="settings-purpose"
            type="text"
            maxLength={PURPOSE_MAX_CHARS}
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder={t.settings.myPurposePlaceholder}
            className="w-full rounded-2xl bg-cream border border-line px-3.5 py-2.5 text-sm font-medium text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
          />
          <p className="mt-1 text-[10.5px] text-ink-muted">
            {purposeOverLimit
              ? t.settings.errorPurposeTooManyWords
              : t.settings.myPurposeHint}
          </p>
        </div>

        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mud-soft mb-1.5">
            <GlobeIcon className="h-3.5 w-3.5" />
            {t.settings.languageLabel}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {LANGUAGE_OPTIONS.map((opt) => {
              const isSelected = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => handleLanguageSelect(opt.code)}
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
            {t.settings.languageHint}
          </p>
        </div>

        <button
          type="submit"
          disabled={busy || purposeOverLimit}
          className="tap-scale w-full rounded-2xl bg-leaf hover:bg-leaf-dark py-3 text-sm font-bold text-cream disabled:opacity-60 cursor-pointer"
        >
          {isPending ? t.common.saving : t.settings.saveChanges}
        </button>
      </form>

      {/* Read-only Info & Links */}
      <section className="rounded-3xl bg-card border border-line divide-y divide-line/80 overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <span className="flex items-center gap-3 text-sm font-medium text-ink">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-leaf-pale text-leaf-dark">
              <PhoneIcon className="h-4 w-4" />
            </span>
            {t.settings.phoneLabel}
          </span>
          <span className="text-xs font-semibold text-ink-muted">
            {profile.phone || t.settings.notSet}
          </span>
        </div>

        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <span className="flex items-center gap-3 text-sm font-medium text-ink">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-cream text-mud">
              <LockIcon className="h-4 w-4" />
            </span>
            {t.settings.batchLabel}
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
            {t.settings.privacyLink}
          </span>
          <ChevronRightIcon className="h-4 w-4 text-mud-soft" />
        </Link>

        <Link
          href="/settings/help"
          className="tap-scale px-4 py-3 flex items-center justify-between text-sm font-medium text-mud hover:bg-cream"
        >
          <span className="flex items-center gap-2.5">
            <SparkLeafIcon className="h-4 w-4 text-leaf" />
            {t.settings.helpLink}
          </span>
          <ChevronRightIcon className="h-4 w-4 text-mud-soft" />
        </Link>
      </section>

      {!supabaseConfigured && (
        <div className="rounded-2xl bg-pending-soft border border-pending/40 px-4 py-3 text-xs text-mud leading-relaxed">
          {t.settings.missingEnvNotice}
        </div>
      )}

      {/* Logout Button */}
      <form action={signOutAction}>
        <button
          type="submit"
          className="tap-scale w-full flex items-center justify-center gap-2 rounded-2xl bg-card border-2 border-mud/30 py-3.5 text-sm font-bold text-mud hover:bg-pending-soft hover:border-pending hover:text-mud-dark cursor-pointer"
        >
          <LogoutIcon className="h-4.5 w-4.5" />
          {t.common.logout}
        </button>
      </form>

      <p className="text-center text-[11px] text-mud-soft">
        {t.settings.footerLine}
      </p>
      </div>
      </div>
    </div>
  );
}
