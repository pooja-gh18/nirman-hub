"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useState } from "react";
import { saveSetupAction, type SetupActionState } from "@/app/actions/auth";
import {
  ArrowRightIcon,
  GlobeIcon,
  GoogleGIcon,
  LeafSprig,
  PhoneIcon,
} from "@/components/Icons";
import { NirmanLogo } from "@/components/NirmanLogo";
import { LANGUAGE_OPTIONS } from "@/lib/dummy-data";
import { getTranslations, setDeviceLanguageCookie } from "@/lib/i18n";
import {
  normalizeNamePart,
  normalizePhone10,
  setPendingSignupCookieClient,
  type PendingSignupData,
} from "@/lib/signup-cookie";
import { createClient } from "@/lib/supabase/client";
import type { LanguageCode } from "@/types/nirman";

interface BatchOption {
  id: string;
  name: string;
}

interface SignupViewProps {
  batches: BatchOption[];
  initialLanguage?: LanguageCode;
  initialPending?: PendingSignupData | null;
  initialErrorCode?: string | null;
  isAuthenticatedNewUser: boolean;
  showNewAccountNotice?: boolean;
  supabaseConfigured: boolean;
  hasLogoImage?: boolean;
}

const INITIAL_STATE: SetupActionState = { error: null };

export function SignupView({
  batches,
  initialLanguage = "en",
  initialPending = null,
  initialErrorCode = null,
  isAuthenticatedNewUser,
  showNewAccountNotice = false,
  supabaseConfigured,
  hasLogoImage = false,
}: SignupViewProps) {
  const [state, formAction, isPending] = useActionState(
    saveSetupAction,
    INITIAL_STATE
  );
  const [firstName, setFirstName] = useState(initialPending?.firstName ?? "");
  const [lastName, setLastName] = useState(initialPending?.lastName ?? "");
  const [phone, setPhone] = useState(initialPending?.phone ?? "");
  const [batchId, setBatchId] = useState(
    initialPending?.batchId && batches.some((b) => b.id === initialPending.batchId)
      ? initialPending.batchId
      : batches[0]?.id || ""
  );
  const [language, setLanguage] = useState<LanguageCode>(
    initialPending?.language ?? initialLanguage
  );
  const [oauthLoading, setOauthLoading] = useState(false);

  const t = getTranslations(language);

  const [localError, setLocalError] = useState<string | null>(
    initialErrorCode === "username_taken"
      ? t.signup.errorUsernameTaken
      : initialErrorCode === "phone_taken"
      ? t.signup.errorPhoneTaken
      : initialErrorCode === "session_expired"
      ? t.signup.errorSessionExpired
      : initialErrorCode === "schema_error"
      ? "Database columns are missing. Please run migration 0018 in Supabase SQL Editor."
      : initialErrorCode === "rls_error"
      ? "Permission blocked saving your profile (RLS). Please check the server logs and database policies."
      : initialErrorCode === "save_failed"
      ? t.setup.errorSaveFailed
      : null
  );

  function handleSelectLanguage(code: LanguageCode) {
    setLanguage(code);
    setDeviceLanguageCookie(code);
  }

  async function handleSignUpWithGoogle() {
    setLocalError(null);
    const cleanFirst = normalizeNamePart(firstName);
    const cleanLast = normalizeNamePart(lastName);
    const cleanPhone = normalizePhone10(phone);

    if (!cleanFirst || !cleanLast) {
      setLocalError(t.signup.errorMissingName);
      return;
    }
    if (cleanPhone.length !== 10) {
      setLocalError(t.setup.errorInvalidPhone);
      return;
    }
    if (!batchId) {
      setLocalError(t.setup.errorMissingBatch);
      return;
    }
    if (!supabaseConfigured) {
      setLocalError(t.login.errorNeedEnvVars);
      return;
    }

    setOauthLoading(true);
    try {
      const supabase = createClient();

      // Pre-check username & phone availability (RPC returns booleans only)
      const { data: availability, error: checkErr } = await supabase.rpc(
        "check_signup_availability",
        {
          p_first_name: cleanFirst,
          p_last_name: cleanLast,
          p_phone: cleanPhone,
        }
      );

      if (checkErr) {
        setLocalError(t.setup.errorSaveFailed);
        setOauthLoading(false);
        return;
      }

      const result = availability as {
        username_available?: boolean;
        phone_available?: boolean;
      } | null;

      if (result && result.username_available === false) {
        setLocalError(t.signup.errorUsernameTaken);
        setOauthLoading(false);
        return;
      }
      if (result && result.phone_available === false) {
        setLocalError(t.signup.errorPhoneTaken);
        setOauthLoading(false);
        return;
      }

      // Preserve entered details across the Google OAuth redirect
      setDeviceLanguageCookie(language);
      setPendingSignupCookieClient({
        firstName: cleanFirst,
        lastName: cleanLast,
        phone: cleanPhone,
        batchId,
        language,
      });

      const redirectTo = `${window.location.origin}/auth/callback?flow=signup`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            prompt: "select_account",
          },
        },
      });
      if (oauthError) {
        setLocalError(oauthError.message);
        setOauthLoading(false);
      }
    } catch {
      setLocalError(t.login.errorStartOauth);
      setOauthLoading(false);
    }
  }

  const displayedError = localError || state.error;

  const formFields = (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="firstName"
            className="block text-xs font-bold uppercase tracking-wider text-mud-soft mb-1.5"
          >
            {t.signup.firstNameLabel}
          </label>
          <input
            id="firstName"
            name="firstName"
            type="text"
            required
            autoComplete="given-name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder={t.signup.firstNamePlaceholder}
            className="w-full rounded-2xl bg-cream border border-line px-3.5 py-2.5 text-sm font-medium text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
          />
        </div>
        <div>
          <label
            htmlFor="lastName"
            className="block text-xs font-bold uppercase tracking-wider text-mud-soft mb-1.5"
          >
            {t.signup.lastNameLabel}
          </label>
          <input
            id="lastName"
            name="lastName"
            type="text"
            required
            autoComplete="family-name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder={t.signup.lastNamePlaceholder}
            className="w-full rounded-2xl bg-cream border border-line px-3.5 py-2.5 text-sm font-medium text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="batchId"
          className="block text-xs font-bold uppercase tracking-wider text-mud-soft mb-1.5"
        >
          {t.setup.batchLabel}
        </label>
        {batches.length === 0 ? (
          <p className="rounded-2xl bg-pending-soft border border-pending/40 px-4 py-3 text-xs font-medium text-mud">
            {t.setup.noBatches}
          </p>
        ) : (
          <select
            id="batchId"
            name="batchId"
            required
            value={batchId}
            onChange={(e) => setBatchId(e.target.value)}
            className="w-full rounded-2xl bg-cream border border-line px-4 py-2.5 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
          >
            {batches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div>
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mud-soft mb-1.5">
          <GlobeIcon className="h-3.5 w-3.5" />
          {t.setup.languageLabel}
        </p>
        <input type="hidden" name="language" value={language} />
        <div className="grid grid-cols-3 gap-2">
          {LANGUAGE_OPTIONS.map((opt) => {
            const isSelected = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => handleSelectLanguage(opt.code)}
                className={`tap-scale rounded-2xl border px-2 py-2 text-center transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-leaf text-cream border-leaf shadow-xs"
                    : "bg-cream text-mud border-line hover:border-leaf-light"
                }`}
              >
                <span className="block text-xs font-bold leading-tight">
                  {opt.label}
                </span>
                <span
                  className={`block text-[11px] mt-0.5 ${
                    isSelected ? "text-leaf-pale" : "text-ink-muted"
                  }`}
                >
                  {opt.native}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label
          htmlFor="phone"
          className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mud-soft mb-1.5"
        >
          <PhoneIcon className="h-3.5 w-3.5" />
          {t.setup.phoneLabel}
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder={t.setup.phonePlaceholder}
          className="w-full rounded-2xl bg-cream border border-line px-4 py-2.5 text-sm font-medium text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
        />
      </div>

      {displayedError && (
        <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending leading-relaxed">
          {displayedError}
        </p>
      )}
    </>
  );

  return (
    <div className="min-h-dvh w-full bg-cream-dark flex justify-center lg:grid lg:grid-cols-2 overflow-x-clip">
      {/* Left half campus photo on laptop */}
      <div className="hidden lg:block relative min-h-dvh w-full overflow-hidden bg-mud">
        <Image
          src="/campus.jpg"
          alt={t.common.brand}
          fill
          priority
          sizes="50vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-mud-dark/65 via-mud-dark/15 to-transparent" />
        <div className="absolute bottom-10 left-10 right-10 text-cream max-w-md">
          <p className="font-serif text-3xl font-bold leading-tight">
            {t.common.brand}
          </p>
          <p className="mt-2 text-sm text-cream/90 leading-relaxed">
            {t.login.footerTagline}
          </p>
        </div>
      </div>

      {/* Right half (full centered mobile frame on < lg) */}
      <div className="nirman-surface relative w-full max-w-[430px] md:max-w-lg lg:max-w-none min-h-dvh flex flex-col justify-between px-5 py-8 shadow-[0_0_40px_rgba(107,74,50,0.14)] lg:shadow-none overflow-hidden">
        <LeafSprig className="pointer-events-none absolute -top-1 -right-4 w-28 h-14 text-leaf-light opacity-55" />

        <div className="my-auto mx-auto w-full max-w-[420px] flex flex-col gap-10 relative z-10">
          <div className="flex justify-center">
            <NirmanLogo hasLogoImage={hasLogoImage} variant="plain" size="lg" />
          </div>

          <div className="rounded-3xl bg-card border border-line p-5 md:p-6 shadow-[0_8px_24px_rgba(107,74,50,0.08)] space-y-5">
            <div className="text-center">
              <h1 className="font-serif text-2xl font-bold text-mud">
                {t.signup.title}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">{t.signup.subtitle}</p>
            </div>

            {showNewAccountNotice && (
              <p className="rounded-2xl bg-pending-soft/80 border border-pending/35 px-3.5 py-2.5 text-xs font-medium text-mud leading-relaxed">
                {t.signup.newAccountNotice}
              </p>
            )}

            {isAuthenticatedNewUser ? (
              <form action={formAction} className="space-y-4">
                {formFields}
                <button
                  type="submit"
                  disabled={isPending || batches.length === 0}
                  className="tap-scale w-full flex items-center justify-center gap-2 rounded-2xl bg-leaf hover:bg-leaf-dark text-cream py-3.5 text-sm font-bold shadow-[0_6px_16px_rgba(63,107,53,0.25)] disabled:opacity-60 cursor-pointer"
                >
                  {isPending ? t.common.saving : t.signup.completeProfileBtn}
                  <ArrowRightIcon className="h-4.5 w-4.5" />
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                {formFields}
                <button
                  type="button"
                  onClick={handleSignUpWithGoogle}
                  disabled={oauthLoading || batches.length === 0}
                  className="tap-scale w-full flex items-center justify-center gap-3 rounded-2xl bg-white border border-line px-4 py-3.5 text-sm font-bold text-ink shadow-xs hover:bg-cream disabled:opacity-60 cursor-pointer"
                >
                  <GoogleGIcon className="h-5 w-5" />
                  {oauthLoading
                    ? t.signup.openingGoogle
                    : t.signup.signUpWithGoogle}
                </button>
              </div>
            )}

            {!isAuthenticatedNewUser && (
              <p className="pt-3 border-t border-line/70 text-center text-xs text-ink-muted">
                {t.signup.alreadyHaveAccount}{" "}
                <Link
                  href="/login"
                  className="font-bold text-leaf hover:underline"
                >
                  {t.signup.logInLink}
                </Link>
              </p>
            )}
          </div>
        </div>

        <p className="relative z-10 text-center text-[11px] text-mud-soft">
          {t.login.footerTagline}
        </p>
      </div>
    </div>
  );
}
