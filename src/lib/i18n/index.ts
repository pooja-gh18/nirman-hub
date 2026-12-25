import en, { type Translations } from "@/lib/i18n/en";
import hi from "@/lib/i18n/hi";
import mr from "@/lib/i18n/mr";
import type { LanguageCode } from "@/types/nirman";

export type { Translations };

export const DEVICE_LANG_COOKIE = "nirman_lang";

const DICTIONARIES: Record<LanguageCode, Translations> = {
  en,
  hi,
  mr,
};

export function isLanguageCode(value: string | null | undefined): value is LanguageCode {
  return value === "en" || value === "hi" || value === "mr";
}

export function getTranslations(lang: LanguageCode = "en"): Translations {
  return DICTIONARIES[lang] ?? en;
}

export function fmt(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : `{${key}}`
  );
}

export function setDeviceLanguageCookie(lang: LanguageCode) {
  if (typeof document === "undefined") return;
  document.cookie = `${DEVICE_LANG_COOKIE}=${lang}; path=/; max-age=31536000; SameSite=Lax`;
}
