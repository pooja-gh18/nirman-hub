import { cookies } from "next/headers";
import { DEVICE_LANG_COOKIE, isLanguageCode } from "@/lib/i18n";
import type { LanguageCode } from "@/types/nirman";

/**
 * Reads the last chosen language cookie on this device (for /login).
 * Falls back to English when not set.
 */
export async function getDeviceLanguage(): Promise<LanguageCode> {
  const cookieStore = await cookies();
  const value = cookieStore.get(DEVICE_LANG_COOKIE)?.value;
  return isLanguageCode(value) ? value : "en";
}
