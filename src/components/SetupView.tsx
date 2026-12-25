"use client";

import Image from "next/image";
import { useActionState, useState } from "react";
import { saveSetupAction, type SetupActionState } from "@/app/actions/auth";
import {
  ArrowRightIcon,
  GlobeIcon,
  LeafSprig,
  PhoneIcon,
} from "@/components/Icons";
import { NirmanLogo } from "@/components/NirmanLogo";
import { LANGUAGE_OPTIONS } from "@/lib/dummy-data";
import { fmt, getTranslations, setDeviceLanguageCookie } from "@/lib/i18n";
import type { Batch, LanguageCode } from "@/types/nirman";

interface SetupViewProps {
  batches: Batch[];
  initialPhone?: string;
  initialBatchId?: string;
  initialLanguage?: LanguageCode;
  userName?: string;
  supabaseConfigured: boolean;
  hasLogoImage?: boolean;
}

const INITIAL_STATE: SetupActionState = { error: null };

export function SetupView({
  batches,
  initialPhone = "+91 ",
  initialBatchId,
  initialLanguage = "en",
  userName,
  supabaseConfigured,
  hasLogoImage = false,
}: SetupViewProps) {
  const [state, formAction, isPending] = useActionState(
    saveSetupAction,
    INITIAL_STATE
  );
  const [phone, setPhone] = useState(initialPhone || "+91 ");
  const [batchId, setBatchId] = useState(initialBatchId || batches[0]?.id || "");
  const [language, setLanguage] = useState<LanguageCode>(initialLanguage);

  const t = getTranslations(language);

  function handleSelectLanguage(code: LanguageCode) {
    setLanguage(code);
    setDeviceLanguageCookie(code);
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
      <div className="nirman-surface relative w-full max-w-[430px] md:max-w-lg lg:max-w-none min-h-dvh flex flex-col justify-between px-5 py-8 shadow-[0_0_40px_rgba(107,74,50,0.14)] lg:shadow-none overflow-hidden">
        <LeafSprig className="pointer-events-none absolute -top-1 -right-4 w-28 h-14 text-leaf-light opacity-55" />

        <div className="my-auto mx-auto w-full max-w-[420px] flex flex-col gap-10 relative z-10">
          <div className="flex justify-center">
            <NirmanLogo hasLogoImage={hasLogoImage} variant="plain" size="lg" />
          </div>

          <div className="rounded-3xl bg-card border border-line p-5 md:p-6 shadow-[0_8px_24px_rgba(107,74,50,0.08)] space-y-5">
            <div className="text-center">
              <h1 className="font-serif text-2xl font-bold text-mud">
                {userName
                  ? fmt(t.setup.welcomeName, { name: userName.split(" ")[0] })
                  : t.setup.title}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">{t.setup.subtitle}</p>
            </div>

            <form action={formAction} className="space-y-5">
              <div>
                <label
                  htmlFor="phone"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mud-soft mb-2"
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
                  className="w-full rounded-2xl bg-cream border border-line px-4 py-3 text-sm font-medium text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
                />
              </div>

              <div>
                <label
                  htmlFor="batchId"
                  className="block text-xs font-bold uppercase tracking-wider text-mud-soft mb-2"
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
                    className="w-full rounded-2xl bg-cream border border-line px-4 py-3 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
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
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mud-soft mb-2">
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
                        className={`tap-scale rounded-2xl border px-2 py-3 text-center transition-colors cursor-pointer ${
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

              {state.error && (
                <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending">
                  {state.error}
                </p>
              )}

              <button
                type="submit"
                disabled={isPending || batches.length === 0}
                className="tap-scale w-full flex items-center justify-center gap-2 rounded-2xl bg-leaf hover:bg-leaf-dark text-cream py-3.5 text-sm font-bold shadow-[0_6px_16px_rgba(63,107,53,0.25)] disabled:opacity-60 cursor-pointer"
              >
                {isPending ? t.common.saving : t.setup.saveAndContinue}
                <ArrowRightIcon className="h-4.5 w-4.5" />
              </button>

              {!supabaseConfigured && (
                <p className="text-center text-[11px] text-ink-muted">
                  {t.setup.demoHint}
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
