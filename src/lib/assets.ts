import fs from "node:fs";
import path from "node:path";

/**
 * Checks on the server whether public/logo.png exists.
 */
export function hasPublicLogo(): boolean {
  try {
    return fs.existsSync(path.join(process.cwd(), "public", "logo.png"));
  } catch {
    return false;
  }
}
