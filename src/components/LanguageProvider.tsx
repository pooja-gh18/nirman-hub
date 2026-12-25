"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  getTranslations,
  setDeviceLanguageCookie,
  type Translations,
} from "@/lib/i18n";
import type { LanguageCode } from "@/types/nirman";

interface LanguageContextValue {
  language: LanguageCode;
  t: Translations;
  setLanguage: (lang: LanguageCode) => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({
  initialLanguage,
  children,
}: {
  initialLanguage: LanguageCode;
  children: ReactNode;
}) {
  const [overrideLang, setOverrideLang] = useState<LanguageCode | null>(null);
  const language = overrideLang ?? initialLanguage;

  useEffect(() => {
    setDeviceLanguageCookie(language);
  }, [language]);

  function setLanguage(next: LanguageCode) {
    setOverrideLang(next);
    setDeviceLanguageCookie(next);
  }

  return (
    <LanguageContext.Provider
      value={{
        language,
        t: getTranslations(language),
        setLanguage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: "en",
      t: getTranslations("en"),
      setLanguage: setDeviceLanguageCookie,
    };
  }
  return ctx;
}
