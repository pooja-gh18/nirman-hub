import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { DEVICE_LANG_COOKIE } from "@/lib/i18n";
import { deleteIncompleteUserIfSafe } from "@/lib/signup-cleanup";
import {
  PENDING_SIGNUP_COOKIE,
  parsePendingSignup,
} from "@/lib/signup-cookie";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const flow = searchParams.get("flow");

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=missing_env`);
  }

  if (!code) {
    console.error("[auth/callback] Missing OAuth code param");
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  const supabase = await createClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    console.error("[auth/callback] exchangeCodeForSession failed:", exchangeError);
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    console.error("[auth/callback] getUser failed:", userError);
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  const cookieStore = await cookies();
  const rawPending = cookieStore.get(PENDING_SIGNUP_COOKIE)?.value;
  const pending = parsePendingSignup(rawPending);

  const clearPending = (res: NextResponse) => {
    res.cookies.delete(PENDING_SIGNUP_COOKIE);
    return res;
  };

  // Use server-only admin client to read authoritative role & setup_completed
  let adminClient: ReturnType<typeof createAdminClient>;
  try {
    adminClient = createAdminClient();
  } catch (err) {
    console.error("[auth/callback] Missing server service-role configuration:", err);
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=missing_env`);
  }

  const { data: profile, error: profileReadError } = await adminClient
    .from("profiles")
    .select("id, role, setup_completed, approval_status, language")
    .eq("id", user.id)
    .maybeSingle();

  if (profileReadError) {
    console.error("[auth/callback] Failed to read profile:", profileReadError);
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/signup?error=save_failed`);
  }

  // 1. Admins always go straight to /admin (NEVER modify or delete)
  if (profile?.role === "admin") {
    return clearPending(NextResponse.redirect(`${origin}/admin`));
  }

  // 2. Existing completed user -> route by approval_status (NEVER overwrite or delete)
  if (profile?.setup_completed === true) {
    const dest = profile.approval_status === "approved" ? "/" : "/pending";
    const res = clearPending(NextResponse.redirect(`${origin}${dest}`));
    if (profile.language) {
      res.cookies.set(DEVICE_LANG_COOKIE, profile.language, {
        path: "/",
        maxAge: 31536000,
        sameSite: "lax",
      });
    }
    return res;
  }

  // Treat as sign-up if ?flow=signup survived OR pending signup cookie is present
  const isSignupFlow = flow === "signup" || Boolean(pending);

  // 3. Came from /login with no completed account -> delete incomplete auth user, sign out, block entry
  if (!isSignupFlow) {
    await deleteIncompleteUserIfSafe(user.id);
    await supabase.auth.signOut();
    return clearPending(
      NextResponse.redirect(`${origin}/login?error=no_account`)
    );
  }

  // 4. Came from /signup, but entered details are missing or expired ->
  //    delete incomplete auth user, sign out, show /signup again with clear message
  if (!pending) {
    console.error("[auth/callback] Signup flow missing/expired pending cookie", {
      flow,
      hasRawCookie: Boolean(rawPending),
    });
    await deleteIncompleteUserIfSafe(user.id);
    await supabase.auth.signOut();
    return clearPending(
      NextResponse.redirect(`${origin}/signup?error=session_expired`)
    );
  }

  // 5. Save ALL details and setup_completed=true in ONE atomic database operation,
  //    and confirm the saved row exists with setup_completed=true before entering the app.
  const fullName = `${pending.firstName} ${pending.lastName}`;
  const avatarUrl =
    (user.user_metadata?.avatar_url as string | undefined) ??
    (user.user_metadata?.picture as string | undefined) ??
    null;

  const { data: savedRow, error: saveError } = await adminClient
    .from("profiles")
    .upsert(
      {
        id: user.id,
        email: user.email ?? null,
        first_name: pending.firstName,
        last_name: pending.lastName,
        full_name: fullName,
        avatar_url: avatarUrl,
        phone: pending.phone,
        batch_id: pending.batchId,
        language: pending.language,
        role: "youth",
        setup_completed: true,
        approval_status: "pending",
        requested_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    )
    .select("id, setup_completed, approval_status")
    .single();

  if (!saveError && savedRow?.id === user.id && savedRow.setup_completed === true) {
    const dest = savedRow.approval_status === "approved" ? "/" : "/pending";
    const res = clearPending(NextResponse.redirect(`${origin}${dest}`));
    res.cookies.set(DEVICE_LANG_COOKIE, pending.language, {
      path: "/",
      maxAge: 31536000,
      sameSite: "lax",
    });
    return res;
  }

  // Log the exact error so it is never silently swallowed
  console.error("[auth/callback] Failed to complete signup profile save:", {
    userId: user.id,
    code: saveError?.code,
    message: saveError?.message,
    details: saveError?.details,
    savedRow,
  });

  // Delete the incomplete auth user + profile (guarded against admins/completed users)
  await deleteIncompleteUserIfSafe(user.id);
  await supabase.auth.signOut();

  const msg = (saveError?.message ?? "").toLowerCase();
  const codeStr = saveError?.code ?? "";
  let errorKey = "save_failed";

  if (
    codeStr === "23505" &&
    (msg.includes("phone") || msg.includes("idx_profiles_unique_phone"))
  ) {
    errorKey = "phone_taken";
  } else if (
    codeStr === "23505" ||
    msg.includes("username") ||
    msg.includes("idx_profiles_unique_username")
  ) {
    errorKey = "username_taken";
  } else if (codeStr === "PGRST204" || codeStr === "42703") {
    errorKey = "schema_error";
  } else if (codeStr === "42501" || !savedRow) {
    errorKey = "rls_error";
  }

  // Keep the pending signup cookie so /signup re-opens pre-filled with entered values
  return NextResponse.redirect(`${origin}/signup?error=${errorKey}`);
}
