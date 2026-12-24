"use client";

import Link from "next/link";
import { useState } from "react";
import { GoogleGIcon, LeafSprig, NirmanEmblem } from "@/components/Icons";
import { createClient } from "@/lib/supabase/client";

interface LoginViewProps {
  supabaseConfigured: boolean;
  errorCode?: string | null;
}

export function LoginView({ supabaseConfigured, errorCode }: LoginViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    errorCode === "auth_failed"
      ? "Google sign-in could not finish. Please try again."
      : errorCode === "missing_env"
      ? "Supabase environment variables are not set up yet."
      : null
  );

  async function handleGoogleSignIn() {
    if (!supabaseConfigured) {
      setError(
        "Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local first, then restart npm run dev."
      );
      return;
    }

    setLoading(true);
    setError(null);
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
      setError("Could not start Google sign-in. Please check your setup and try again.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh w-full bg-cream-dark flex justify-center">
      <div className="nirman-surface relative w-full max-w-[430px] min-h-dvh flex flex-col justify-between px-6 py-10 shadow-[0_0_40px_rgba(107,74,50,0.14)] overflow-hidden">
        <LeafSprig className="pointer-events-none absolute -top-1 -right-4 w-32 h-16 text-leaf-light opacity-55 rotate-12" />
        <LeafSprig className="pointer-events-none absolute bottom-10 -left-6 w-32 h-16 text-leaf-light opacity-45 -rotate-12 scale-x-[-1]" />

        <div className="pt-8 text-center relative z-10">
          <NirmanEmblem className="w-16 h-16" />
          <h1 className="mt-5 font-serif text-3xl font-bold tracking-tight text-mud">
            NIRMAN
          </h1>
          <p className="mt-1 text-sm font-semibold text-leaf tracking-wide">
            Youth for Purposeful Life
          </p>
        </div>

        <div className="relative z-10 rounded-3xl bg-card border border-line p-6 shadow-[0_10px_30px_rgba(107,74,50,0.08)]">
          <h2 className="font-serif text-xl font-bold text-mud text-center">
            Welcome back
          </h2>
          <p className="mt-2 text-center text-sm leading-relaxed text-ink-muted">
            Sign in with Google to continue your 12-month journey of books, films, articles, and reflections.
          </p>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="tap-scale mt-6 w-full flex items-center justify-center gap-3 rounded-2xl bg-white border border-line px-4 py-3.5 text-sm font-bold text-ink shadow-xs hover:bg-cream disabled:opacity-60 cursor-pointer"
          >
            <GoogleGIcon className="h-5 w-5" />
            {loading ? "Opening Google..." : "Continue with Google"}
          </button>

          {error && (
            <p className="mt-4 rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-medium text-mud leading-relaxed">
              {error}
            </p>
          )}

          {!supabaseConfigured && (
            <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-muted">
              Waiting for Supabase keys in <code className="font-mono">.env.local</code>.
            </p>
          )}
        </div>

        <div className="relative z-10 text-center space-y-2">
          {!supabaseConfigured && (
            <Link
              href="/"
              className="inline-block text-xs font-bold text-leaf underline"
            >
              Preview Home (demo mode)
            </Link>
          )}
          <p className="text-[11px] text-mud-soft">
            Rooted in reflection, empathy, and purposeful action.
          </p>
        </div>
      </div>
    </div>
  );
}
