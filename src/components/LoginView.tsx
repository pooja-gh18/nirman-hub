"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { GoogleGIcon, LeafSprig } from "@/components/Icons";
import { NirmanLogo } from "@/components/NirmanLogo";
import { getTranslations } from "@/lib/i18n";
import { clearPendingSignupCookieClient } from "@/lib/signup-cookie";
import { createClient } from "@/lib/supabase/client";
import type { LanguageCode } from "@/types/nirman";

interface LoginViewProps {
  supabaseConfigured: boolean;
  errorCode?: string | null;
  hasLogoImage?: boolean;
  language?: LanguageCode;
}

export function LoginView({
  supabaseConfigured,
  errorCode,
  hasLogoImage = false,
  language = "en",
}: LoginViewProps) {
  const t = getTranslations(language);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    errorCode === "no_account"
      ? t.login.errorNoAccount
      : errorCode === "auth_failed"
      ? t.login.errorAuthFailed
      : errorCode === "missing_env"
      ? t.login.errorMissingEnv
      : null
  );

  async function handleGoogleSignIn() {
    if (!supabaseConfigured) {
      setError(t.login.errorNeedEnvVars);
      return;
    }

    setLoading(true);
    setError(null);
    // Clear any stale /signup cookie so /login is always treated as a returning login
    clearPendingSignupCookieClient();
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback`;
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
        setError(oauthError.message);
        setLoading(false);
      }
    } catch {
      setError(t.login.errorStartOauth);
      setLoading(false);
    }
  }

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
      <div className="nirman-surface relative w-full max-w-[430px] md:max-w-lg lg:max-w-none min-h-dvh flex flex-col justify-between px-6 py-10 shadow-[0_0_40px_rgba(107,74,50,0.14)] lg:shadow-none overflow-hidden">
        <LeafSprig className="pointer-events-none absolute -top-1 -right-4 w-32 h-16 text-leaf-light opacity-55 rotate-12" />
        <LeafSprig className="pointer-events-none absolute bottom-10 -left-6 w-32 h-16 text-leaf-light opacity-45 -rotate-12 scale-x-[-1]" />

        <div className="my-auto mx-auto w-full max-w-[400px] flex flex-col gap-10 relative z-10">
          <div className="flex justify-center">
            <NirmanLogo hasLogoImage={hasLogoImage} variant="plain" size="lg" />
          </div>

          <div className="rounded-3xl bg-card border border-line p-6 shadow-[0_10px_30px_rgba(107,74,50,0.08)]">
            <h2 className="font-serif text-xl font-bold text-mud text-center">
              {t.login.welcomeTitle}
            </h2>
            <p className="mt-2 text-center text-sm leading-relaxed text-ink-muted">
              {t.login.description}
            </p>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="tap-scale mt-6 w-full flex items-center justify-center gap-3 rounded-2xl bg-white border border-line px-4 py-3.5 text-sm font-bold text-ink shadow-xs hover:bg-cream disabled:opacity-60 cursor-pointer"
            >
              <GoogleGIcon className="h-5 w-5" />
              {loading ? t.login.openingGoogle : t.login.continueWithGoogle}
            </button>

            {error && (
              <div className="mt-4 rounded-xl bg-pending-soft border border-pending/40 px-3 py-2.5 text-xs font-medium text-mud leading-relaxed space-y-2.5">
                <p>{error}</p>
                {errorCode === "no_account" && (
                  <Link
                    href="/signup"
                    className="tap-scale inline-flex w-full items-center justify-center rounded-xl bg-leaf hover:bg-leaf-dark px-3 py-2 text-xs font-bold text-cream"
                  >
                    {t.login.createAccountLink}
                  </Link>
                )}
              </div>
            )}

            {!supabaseConfigured && (
              <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-muted">
                {t.login.missingEnvHint} <code className="font-mono">.env.local</code>.
              </p>
            )}

            {errorCode !== "no_account" && (
              <p className="mt-5 pt-4 border-t border-line/70 text-center text-xs text-ink-muted">
                {t.login.newHerePrompt}{" "}
                <Link
                  href="/signup"
                  className="font-bold text-leaf hover:underline"
                >
                  {t.login.createAccountLink}
                </Link>
              </p>
            )}
          </div>
        </div>

        <div className="relative z-10 text-center space-y-2">
          {!supabaseConfigured && (
            <Link
              href="/"
              className="inline-block text-xs font-bold text-leaf underline"
            >
              {t.login.previewHome}
            </Link>
          )}
          <p className="text-[11px] text-mud-soft">
            {t.login.footerTagline}
          </p>
        </div>
      </div>
    </div>
  );
}
