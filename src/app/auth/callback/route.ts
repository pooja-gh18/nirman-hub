import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { DEVICE_LANG_COOKIE } from "@/lib/i18n";
import {
  PENDING_SIGNUP_COOKIE,
  parsePendingSignup,
} from "@/lib/signup-cookie";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const flow = searchParams.get("flow");

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=missing_env`);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const cookieStore = await cookies();
        const pending = parsePendingSignup(
          cookieStore.get(PENDING_SIGNUP_COOKIE)?.value
        );

        const clearPending = (res: NextResponse) => {
          res.cookies.delete(PENDING_SIGNUP_COOKIE);
          return res;
        };

        const { data: profile } = await supabase
          .from("profiles")
          .select("role, setup_completed, language")
          .eq("id", user.id)
          .maybeSingle();

        // 1. Admins always go straight to /admin
        if (profile?.role === "admin") {
          return clearPending(NextResponse.redirect(`${origin}/admin`));
        }

        // 2. Existing user -> go to Home WITHOUT overwriting their details
        if (profile?.setup_completed) {
          const res = clearPending(NextResponse.redirect(`${origin}/`));
          if (profile.language) {
            res.cookies.set(DEVICE_LANG_COOKIE, profile.language, {
              path: "/",
              maxAge: 31536000,
              sameSite: "lax",
            });
          }
          return res;
        }

        // 3. Came from /login with no completed profile -> sign out and block entry!
        if (flow !== "signup") {
          await supabase.auth.signOut();
          return clearPending(
            NextResponse.redirect(`${origin}/login?error=no_account`)
          );
        }

        // 4. Came from /signup, but entered details are missing or expired -> sign out,
        //    never leave a half-created user inside the app, and show /signup again.
        if (!pending) {
          await supabase.auth.signOut();
          return clearPending(
            NextResponse.redirect(`${origin}/signup?error=session_expired`)
          );
        }

        // 5. New user from /signup with complete details -> save (never using Google name/email)
        const fullName = `${pending.firstName} ${pending.lastName}`;
        const avatarUrl =
          (user.user_metadata?.avatar_url as string | undefined) ??
          (user.user_metadata?.picture as string | undefined) ??
          null;

        const { error: upsertError } = await supabase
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
              setup_completed: true,
            },
            { onConflict: "id" }
          );

        if (!upsertError) {
          const res = clearPending(NextResponse.redirect(`${origin}/`));
          res.cookies.set(DEVICE_LANG_COOKIE, pending.language, {
            path: "/",
            maxAge: 31536000,
            sameSite: "lax",
          });
          return res;
        }

        // If username or phone was taken while redirecting to Google:
        // sign out (no half-created session) and keep the pending cookie so /signup
        // re-opens pre-filled with the entered values and an error message.
        await supabase.auth.signOut();
        const msg = (upsertError.message ?? "").toLowerCase();
        const isPhoneTaken =
          msg.includes("phone") || msg.includes("idx_profiles_unique_phone");
        const isUsernameTaken =
          msg.includes("username") ||
          msg.includes("full_name") ||
          msg.includes("idx_profiles_unique_username");
        const errorKey = isPhoneTaken
          ? "phone_taken"
          : isUsernameTaken || upsertError.code === "23505"
          ? "username_taken"
          : "save_failed";
        return NextResponse.redirect(`${origin}/signup?error=${errorKey}`);
      }
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
