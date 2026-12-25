import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getCurrentProfileResult } from "@/lib/auth";

async function HelpContent() {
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
        <h2 className="font-serif text-xl font-bold text-mud">
          How to use NIRMAN Hub
        </h2>
        <ol className="list-decimal list-inside space-y-2.5 text-xs leading-relaxed text-ink-muted">
          <li>
            <strong className="text-mud">Pre-workshop:</strong> Before your Workshop 1.0 date, open <strong>Calendar</strong> to see your batch&apos;s pre-workshop items. Complete each item by writing a short reflection (+10 points each).
          </li>
          <li>
            <strong className="text-mud">12-Month Plan:</strong> From Workshop 1.0 onward, tap <strong>Add Resource to 12-Month Plan</strong> in Calendar to filter books, movies, and articles, search titles, and pick dates.
          </li>
          <li>
            <strong className="text-mud">Journey &amp; Flags:</strong> The <strong>Journey</strong> tab opens at the start (Pre-workshop). Scroll up through 1.0, your 12 months, and 2.0. Tap any <strong>R</strong> flag to re-read your saved reflections.
          </li>
          <li>
            <strong className="text-mud">Letter to Self:</strong> After Workshop 1.0 begins, tap <strong>Letter to Self</strong> on Journey to write one letter. Once sealed, it stays locked until Workshop 2.0.
          </li>
          <li>
            <strong className="text-mud">Photo Memories:</strong> From Workshop 1.0 onward, upload and view memories with your batch in the <strong>Photos</strong> tab.
          </li>
        </ol>
      </section>

      <section className="rounded-3xl bg-card border border-line p-5 space-y-2">
        <h3 className="font-serif text-base font-bold text-mud">
          Need help?
        </h3>
        <p className="text-xs leading-relaxed text-ink-muted">
          If you have trouble signing in, updating your batch, or completing an activity, please reach out to your NIRMAN coordinator:
        </p>
        <div className="rounded-2xl bg-cream border border-line p-3.5 text-xs space-y-1 text-mud">
          <p>
            <strong>Email:</strong> [support@nirman-example.org]
          </p>
          <p>
            <strong>Phone / WhatsApp:</strong> [+91 XXXXX XXXXX]
          </p>
          <p className="text-[11px] text-ink-muted pt-1">
            (Placeholder — replace with your official NIRMAN coordinator contact.)
          </p>
        </div>
      </section>
    </div>
  );
}

export default function HelpPage() {
  return (
    <AppShell title="Help & Support" subtitle="Getting started & contact" backHref="/settings">
      <Suspense fallback={<div className="p-6 text-sm text-ink-muted">Loading...</div>}>
        <HelpContent />
      </Suspense>
    </AppShell>
  );
}
