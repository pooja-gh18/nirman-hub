import Link from "next/link";
import { GoogleGIcon, LeafSprig, NirmanEmblem } from "@/components/Icons";

export function LoginView() {
  return (
    <div className="min-h-dvh w-full bg-cream-dark flex justify-center">
      <div className="nirman-surface relative w-full max-w-[430px] min-h-dvh flex flex-col justify-between px-6 py-10 shadow-[0_0_40px_rgba(107,74,50,0.14)] overflow-hidden">
        {/* Decorative top & bottom leaf sprigs */}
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
            Sign in to continue your 12-month journey of books, films, articles, and reflections.
          </p>

          <Link
            href="/setup"
            className="tap-scale mt-6 w-full flex items-center justify-center gap-3 rounded-2xl bg-white border border-line px-4 py-3.5 text-sm font-bold text-ink shadow-xs hover:bg-cream"
          >
            <GoogleGIcon className="h-5 w-5" />
            Continue with Google
          </Link>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-muted">
            Stage 1 preview: clicking{" "}
            <span className="font-semibold text-mud">Continue with Google</span>{" "}
            opens the Setup screen. Real Google sign-in connects in Stage 2.
          </p>
        </div>

        <div className="relative z-10 text-center space-y-2">
          <Link
            href="/"
            className="inline-block text-xs font-bold text-leaf underline"
          >
            Skip to Home preview
          </Link>
          <p className="text-[11px] text-mud-soft">
            Rooted in reflection, empathy, and purposeful action.
          </p>
        </div>
      </div>
    </div>
  );
}
