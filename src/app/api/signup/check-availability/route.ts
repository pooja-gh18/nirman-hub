import { NextResponse, type NextRequest } from "next/server";
import { normalizeNamePart, normalizePhone10 } from "@/lib/signup-cookie";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";

// Simple per-instance in-memory rate limit (15 checks per 60 seconds per IP).
// Works on Vercel without paid services; resets on cold starts and is not shared
// across multiple serverless instances/regions.
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 15;
const ipHits = new Map<string, number[]>();

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const prev = ipHits.get(ip) ?? [];
  const fresh = prev.filter((ts) => now - ts < WINDOW_MS);
  if (fresh.length >= MAX_REQUESTS_PER_WINDOW) {
    ipHits.set(ip, fresh);
    return true;
  }
  fresh.push(now);
  ipHits.set(ip, fresh);

  // Light cleanup so the map never grows unbounded
  if (ipHits.size > 500) {
    for (const [key, timestamps] of ipHits.entries()) {
      const kept = timestamps.filter((ts) => now - ts < WINDOW_MS);
      if (kept.length === 0) ipHits.delete(key);
      else ipHits.set(key, kept);
    }
  }
  return false;
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      username_available: true,
      phone_available: true,
    });
  }

  const ip = getClientIp(request);
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { error: "Too many checks. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  let body: { firstName?: string; lastName?: string; phone?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const firstName = normalizeNamePart(String(body.firstName ?? ""));
  const lastName = normalizeNamePart(String(body.lastName ?? ""));
  const phone = normalizePhone10(String(body.phone ?? ""));

  if (!firstName || !lastName || phone.length !== 10) {
    return NextResponse.json(
      { error: "Please enter your name and a valid 10-digit phone number." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("check_signup_availability", {
      p_first_name: firstName,
      p_last_name: lastName,
      p_phone: phone,
    });

    if (error) {
      console.error("[check-availability] RPC failed:", error);
      return NextResponse.json(
        { error: "Could not check availability right now." },
        { status: 500 }
      );
    }

    const res = data as {
      username_available?: boolean;
      phone_available?: boolean;
    } | null;

    return NextResponse.json({
      username_available: res?.username_available !== false,
      phone_available: res?.phone_available !== false,
    });
  } catch (err) {
    console.error("[check-availability] Unexpected error:", err);
    return NextResponse.json(
      { error: "Could not check availability right now." },
      { status: 500 }
    );
  }
}
