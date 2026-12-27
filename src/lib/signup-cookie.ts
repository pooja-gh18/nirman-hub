import type { LanguageCode } from "@/types/nirman";

export const PENDING_SIGNUP_COOKIE = "nirman_pending_signup";

export interface PendingSignupData {
  firstName: string;
  lastName: string;
  phone: string;
  batchId: string;
  language: LanguageCode;
}

export function normalizeNamePart(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function normalizePhone10(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function serializePendingSignup(data: PendingSignupData): string {
  return encodeURIComponent(JSON.stringify(data));
}

export function parsePendingSignup(raw: string | undefined): PendingSignupData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<PendingSignupData>;
    const firstName = normalizeNamePart(String(parsed.firstName ?? ""));
    const lastName = normalizeNamePart(String(parsed.lastName ?? ""));
    const phone = normalizePhone10(String(parsed.phone ?? ""));
    const batchId = String(parsed.batchId ?? "").trim();
    const language = parsed.language;
    if (
      !firstName ||
      !lastName ||
      phone.length !== 10 ||
      !batchId ||
      (language !== "en" && language !== "hi" && language !== "mr")
    ) {
      return null;
    }
    return { firstName, lastName, phone, batchId, language };
  } catch {
    return null;
  }
}

export function setPendingSignupCookieClient(data: PendingSignupData) {
  if (typeof document === "undefined") return;
  const value = serializePendingSignup(data);
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${PENDING_SIGNUP_COOKIE}=${value}; path=/; max-age=600; SameSite=Lax${secure}`;
}

export function clearPendingSignupCookieClient() {
  if (typeof document === "undefined") return;
  const secure =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${PENDING_SIGNUP_COOKIE}=; path=/; max-age=0; SameSite=Lax${secure}`;
}
