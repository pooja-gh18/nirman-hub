import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getCurrentProfileResult } from "@/lib/auth";
import { getTranslations } from "@/lib/i18n";

async function HelpContent() {
  const result = await getCurrentProfileResult();

  if (result.configured && !result.authenticated) {
    redirect("/login");
  }
  if (result.configured && result.authenticated && result.profile.role === "admin") {
    redirect("/admin");
  }

  const t = getTranslations(result.profile.language);

  return (
    <AppShell pageKey="help" backHref="/settings" language={result.profile.language}>
      <div className="px-4 md:px-6 lg:px-8 py-4 lg:py-6 space-y-4 max-w-2xl">
        <section className="rounded-3xl bg-card border border-line p-5 space-y-3">
          <h2 className="font-serif text-xl font-bold text-mud">
            {t.help.heading}
          </h2>
          <ol className="list-decimal list-inside space-y-2.5 text-xs leading-relaxed text-ink-muted">
            {t.help.steps.map((step) => (
              <li key={step.label}>
                <strong className="text-mud">{step.label}</strong> {step.body}
              </li>
            ))}
          </ol>
        </section>

        <section className="rounded-3xl bg-card border border-line p-5 space-y-2">
          <h3 className="font-serif text-base font-bold text-mud">
            {t.help.needHelpHeading}
          </h3>
          <p className="text-xs leading-relaxed text-ink-muted">
            {t.help.needHelpBody}
          </p>
          <div className="rounded-2xl bg-cream border border-line p-3.5 text-xs space-y-1 text-mud">
            <p>
              <strong>{t.help.emailLabel}</strong> {t.help.emailValue}
            </p>
            <p>
              <strong>{t.help.phoneLabel}</strong> {t.help.phoneValue}
            </p>
            <p className="text-[11px] text-ink-muted pt-1">
              {t.help.placeholderNote}
            </p>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default function HelpPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-cream-dark" />}>
      <HelpContent />
    </Suspense>
  );
}
