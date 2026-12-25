import type { LanguageCode } from "@/types/nirman";

export const PENDING_SIGNUP_COOKIE = "nirman_pending_signup";

export interface PendingSignupData {
  phone: string;
  batchId: string;
  language: LanguageCode;
}

export function serializePendingSignup(data: PendingSignupData): string {
  return encodeURIComponent(JSON.stringify(data));
}

export function parsePendingSignup(raw: string | undefined): PendingSignupData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<PendingSignupData>;
    const phone = String(parsed.phone ?? "").trim();
    const batchId = String(parsed.batchId ?? "").trim();
    const language = parsed.language;
    const digits = phone.replace(/\D/g, "");
    if (
      digits.length < 10 ||
      !batchId ||
      (language !== "en" && language !== "hi" && language !== "mr")
    ) {
      return null;
    }
    return { phone, batchId, language };
  } catch {
    return null;
  }
}

export function setPendingSignupCookieClient(data: PendingSignupData) {
  if (typeof document === "undefined") return;
  const value = serializePendingSignup(data);
  document.cookie = `${PENDING_SIGNUP_COOKIE}=${value}; path=/; max-age=600; SameSite=Lax`;
}
