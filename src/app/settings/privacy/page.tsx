import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getCurrentProfileResult } from "@/lib/auth";

async function PrivacyContent() {
  const result = await getCurrentProfileResult();

  if (result.configured && !result.authenticated) {
    redirect("/login");
  }
  if (result.configured && result.authenticated && result.profile.role === "admin") {
    redirect("/admin");
  }

  return (
    <div className="px-4 py-4 space-y-4">
      <section className="rounded-3xl bg-card border border-line p-5 space-y-3">
        <span className="inline-block rounded-full bg-leaf-pale px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-leaf-dark">
          Draft Policy
        </span>
        <h2 className="font-serif text-xl font-bold text-mud">
          Your privacy matters at NIRMAN
        </h2>
        <p className="text-sm leading-relaxed text-ink-muted">
          NIRMAN - Youth for Purposeful Life collects only what is needed to support your 12-month learning journey. Below is a clear summary of what we store and who can see it.
        </p>
      </section>

      <section className="rounded-3xl bg-card border border-line p-5 space-y-3 text-sm leading-relaxed text-ink">
        <h3 className="font-serif text-base font-bold text-mud">
          What we collect &amp; who can see it
        </h3>
        <ul className="space-y-2.5 text-xs text-ink-muted">
          <li>
            <strong className="text-mud">Name, Email &amp; Phone:</strong> Used to identify your account, group you into your batch, and send daily activity reminders. Visible to you and your batch admin (for coordination and reports).
          </li>
          <li>
            <strong className="text-mud">Profile Picture &amp; Banner:</strong> Stored privately in your own account folder. Visible only to you.
          </li>
          <li>
            <strong className="text-mud">Batch Photos:</strong> Stored in a private batch bucket. Visible only to members of your batch (from Workshop 1.0 onward) and the admin.
          </li>
          <li>
            <strong className="text-mud">Activities &amp; Points:</strong> Your planned resources and completion counts are visible to you, and batch/individual <em>counts</em> (points, books, movies, articles, videos) are visible to the admin.
          </li>
          <li>
            <strong className="text-mud">Reflections:</strong> Strictly private. Visible <strong>only to you</strong>. Admins can never read your reflection text.
          </li>
          <li>
            <strong className="text-mud">Letter to Self:</strong> Strictly private and locked by database security rules (Row Level Security). Nobody — not even you or the admin — can read or edit it until your batch&apos;s Workshop 2.0 date.
          </li>
        </ul>
      </section>

      <section className="rounded-3xl bg-card border border-line p-5 space-y-2">
        <h3 className="font-serif text-base font-bold text-mud">
          Your controls
        </h3>
        <p className="text-xs leading-relaxed text-ink-muted">
          You can update your name, language preference, profile picture, and banner anytime in Settings. You can also delete any batch photo you uploaded. For account or data requests, contact your NIRMAN coordinator via the Help page.
        </p>
      </section>
    </div>
  );
}

export default function PrivacyPage() {
  return (
    <AppShell title="Privacy Policy" subtitle="What we collect & protect" backHref="/settings">
      <Suspense fallback={<div className="p-6 text-sm text-ink-muted">Loading...</div>}>
        <PrivacyContent />
      </Suspense>
    </AppShell>
  );
}
