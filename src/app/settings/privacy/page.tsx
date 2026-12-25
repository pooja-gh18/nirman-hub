import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getCurrentProfileResult } from "@/lib/auth";
import { getTranslations } from "@/lib/i18n";

async function PrivacyContent() {
  const result = await getCurrentProfileResult();

  if (result.configured && !result.authenticated) {
    redirect("/login");
  }
  if (result.configured && result.authenticated && result.profile.role === "admin") {
    redirect("/admin");
  }

  const t = getTranslations(result.profile.language);

  return (
    <AppShell pageKey="privacy" backHref="/settings" language={result.profile.language}>
      <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-4 max-w-2xl">
        <section className="rounded-3xl bg-card border border-line p-5 space-y-3">
          <span className="inline-block rounded-full bg-leaf-pale px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-leaf-dark">
            {t.privacy.draftBadge}
          </span>
          <h2 className="font-serif text-xl font-bold text-mud">
            {t.privacy.heading}
          </h2>
          <p className="text-sm leading-relaxed text-ink-muted">
            {t.privacy.intro}
          </p>
        </section>

        <section className="rounded-3xl bg-card border border-line p-5 space-y-3 text-sm leading-relaxed text-ink">
          <h3 className="font-serif text-base font-bold text-mud">
            {t.privacy.collectHeading}
          </h3>
          <ul className="space-y-2.5 text-xs text-ink-muted">
            {t.privacy.items.map((item) => (
              <li key={item.label}>
                <strong className="text-mud">{item.label}</strong> {item.body}
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-3xl bg-card border border-line p-5 space-y-2">
          <h3 className="font-serif text-base font-bold text-mud">
            {t.privacy.controlsHeading}
          </h3>
          <p className="text-xs leading-relaxed text-ink-muted">
            {t.privacy.controlsBody}
          </p>
        </section>
      </div>
    </AppShell>
  );
}

export default function PrivacyPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-cream-dark" />}>
      <PrivacyContent />
    </Suspense>
  );
}
