"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  ArrowRightIcon,
  GlobeIcon,
  LeafSprig,
  NirmanEmblem,
  PhoneIcon,
} from "@/components/Icons";
import { DUMMY_BATCHES, LANGUAGE_OPTIONS } from "@/lib/dummy-data";
import type { LanguageCode } from "@/types/nirman";

export function SetupView() {
  const router = useRouter();
  const [phone, setPhone] = useState("+91 ");
  const [batchId, setBatchId] = useState(DUMMY_BATCHES[0].id);
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10) {
      setError("Please enter a valid 10-digit phone number.");
      return;
    }
    setError(null);
    router.push("/");
  }

  return (
    <div className="min-h-dvh w-full bg-cream-dark flex justify-center">
      <div className="nirman-surface relative w-full max-w-[430px] min-h-dvh flex flex-col px-5 py-8 shadow-[0_0_40px_rgba(107,74,50,0.14)] overflow-hidden">
        <LeafSprig className="pointer-events-none absolute -top-1 -right-4 w-28 h-14 text-leaf-light opacity-55" />

        <div className="relative z-10 text-center mt-2">
          <NirmanEmblem className="w-12 h-12" />
          <h1 className="mt-3 font-serif text-2xl font-bold text-mud">
            Set up your profile
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Tell us your batch and preferred language to begin.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="relative z-10 mt-6 rounded-3xl bg-card border border-line p-5 shadow-[0_8px_24px_rgba(107,74,50,0.08)] space-y-5"
        >
          {/* Phone number */}
          <div>
            <label
              htmlFor="phone"
              className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mud-soft mb-2"
            >
              <PhoneIcon className="h-3.5 w-3.5" />
              Phone Number
            </label>
            <input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-2xl bg-cream border border-line px-4 py-3 text-sm font-medium text-ink placeholder:text-ink-muted/60 focus:outline-none focus:ring-2 focus:ring-leaf"
            />
          </div>

          {/* Batch selector */}
          <div>
            <label
              htmlFor="batch"
              className="block text-xs font-bold uppercase tracking-wider text-mud-soft mb-2"
            >
              Choose Batch
            </label>
            <select
              id="batch"
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="w-full rounded-2xl bg-cream border border-line px-4 py-3 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
            >
              {DUMMY_BATCHES.map((batch) => (
                <option key={batch.id} value={batch.id}>
                  {batch.name}
                </option>
              ))}
            </select>
          </div>

          {/* Language selector: English / Hindi / Marathi */}
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mud-soft mb-2">
              <GlobeIcon className="h-3.5 w-3.5" />
              Preferred Language
            </p>
            <div className="grid grid-cols-3 gap-2">
              {LANGUAGE_OPTIONS.map((opt) => {
                const isSelected = language === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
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

          {error && (
            <p className="rounded-xl bg-pending-soft border border-pending/40 px-3 py-2 text-xs font-semibold text-pending">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="tap-scale w-full flex items-center justify-center gap-2 rounded-2xl bg-leaf hover:bg-leaf-dark text-cream py-3.5 text-sm font-bold shadow-[0_6px_16px_rgba(63,107,53,0.25)] cursor-pointer"
          >
            Save &amp; Continue
            <ArrowRightIcon className="h-4.5 w-4.5" />
          </button>

          <p className="text-center text-[11px] text-ink-muted">
            Stage 1 preview: profile details will be saved to Supabase in Stage 2.
          </p>
        </form>
      </div>
    </div>
  );
}
