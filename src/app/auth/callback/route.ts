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

        // 3. New user with pre-filled signup details from /signup -> save & go Home
        if (pending) {
          const fullName =
            (user.user_metadata?.full_name as string | undefined) ??
            (user.user_metadata?.name as string | undefined) ??
            null;
          const avatarUrl =
            (user.user_metadata?.avatar_url as string | undefined) ??
            (user.user_metadata?.picture as string | undefined) ??
            null;

          // Never touch `role` (also protected by RLS + trigger)
          const { error: upsertError } = await supabase
            .from("profiles")
            .upsert(
              {
                id: user.id,
                email: user.email ?? null,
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
        }

        // 4. New Google account without saved details (e.g. came from /login)
        // Send straight to /signup with a short message — NO second Google sign-in!
        return clearPending(
          NextResponse.redirect(`${origin}/signup?reason=new_account`)
        );
      }
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
