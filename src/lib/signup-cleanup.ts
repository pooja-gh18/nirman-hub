import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Server-only helper that deletes an incomplete auth user (and its profile).
 * HARD SAFETY GUARD: Always re-reads the profile from the database using the
 * service role client and REFUSES to delete admins or anyone with
 * `setup_completed = true`.
 */
export async function deleteIncompleteUserIfSafe(userId: string): Promise<boolean> {
  if (!userId) return false;

  try {
    const admin = createAdminClient();

    const { data: profile, error: readErr } = await admin
      .from("profiles")
      .select("id, role, setup_completed, approval_status")
      .eq("id", userId)
      .maybeSingle();

    if (readErr) {
      console.error("[signup-cleanup] Could not verify profile before delete:", readErr);
      return false;
    }

    // NEVER delete admins, completed accounts, or completed pending/rejected accounts
    if (
      profile &&
      (profile.role === "admin" ||
        profile.setup_completed === true ||
        profile.approval_status === "approved" ||
        profile.approval_status === "rejected")
    ) {
      console.warn("[signup-cleanup] Refused to delete protected account:", {
        userId,
        role: profile.role,
        setupCompleted: profile.setup_completed,
        approvalStatus: profile.approval_status,
      });
      return false;
    }

    // Delete incomplete profile explicitly (protected by role & setup_completed filter),
    // then delete the auth user (which also cascades any remaining FK references).
    if (profile) {
      await admin
        .from("profiles")
        .delete()
        .eq("id", userId)
        .eq("role", "youth")
        .eq("setup_completed", false);
    }

    const { error: deleteErr } = await admin.auth.admin.deleteUser(userId);
    if (deleteErr) {
      console.error("[signup-cleanup] Failed to delete incomplete auth user:", deleteErr);
      return false;
    }

    return true;
  } catch (err) {
    console.error("[signup-cleanup] Unexpected error during cleanup:", err);
    return false;
  }
}
