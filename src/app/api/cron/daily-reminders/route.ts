import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runDailyReminders } from "@/lib/reminders";

function safeSecretEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isAuthorized(request: NextRequest): { ok: boolean; reason?: string } {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return { ok: false, reason: "CRON_SECRET is not configured on the server." };
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${cronSecret}`;
  if (!safeSecretEqual(authHeader, expected)) {
    return { ok: false, reason: "Unauthorized" };
  }

  return { ok: true };
}

async function handleCron(request: NextRequest) {
  const auth = isAuthorized(request);
  if (!auth.ok) {
    const status = auth.reason === "Unauthorized" ? 401 : 500;
    return NextResponse.json({ ok: false, error: auth.reason }, { status });
  }

  try {
    const testEmail = request.nextUrl.searchParams.get("testEmail");
    const forceTest = request.nextUrl.searchParams.get("forceTest") === "1";

    const summary = await runDailyReminders({
      testEmail,
      forceTest,
    });

    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to run daily reminders.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
