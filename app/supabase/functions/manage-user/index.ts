import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

type AppRole = "admin" | "staff" | "finance_staff";

const ALLOWED_ROLES: AppRole[] = [
  "admin",
  "staff",
  "finance_staff",
];

function jsonResponse(
  body: Record<string, unknown>,
  status = 200
) {
  return Response.json(body, { status });
}

async function hasManageUsersPermission(
  admin: any,
  userId: string
): Promise<boolean> {
  // Check whether the caller has an active profile.
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw profileError;

  if (!profile || !profile.is_active) {
    return false;
  }

  // Get the caller's role.
  const { data: userRole, error: roleError } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();

  if (roleError) throw roleError;
  if (!userRole) return false;

  if (userRole.role === "super_admin") {
    return true;
  }

  // Check explicit permission override first.
  const { data: override, error: overrideError } = await admin
    .from("user_permission_overrides")
    .select("is_granted")
    .eq("user_id", userId)
    .eq("permission_code", "system.manage_users")
    .maybeSingle();

  if (overrideError) throw overrideError;

  if (override) {
    return override.is_granted === true;
  }

  // Otherwise, check the caller's role permissions.
  const { data: permission, error: permissionError } = await admin
    .from("role_permissions")
    .select("permission_code")
    .eq("role", userRole.role)
    .eq("permission_code", "system.manage_users")
    .maybeSingle();

  if (permissionError) throw permissionError;

  return !!permission;
}

export default {
  fetch: withSupabase(
    { auth: "user" },
    async (req, ctx) => {
      try {
        const callerId = ctx.userClaims?.id;

        if (!callerId) {
          return jsonResponse(
            { error: "Authentication required." },
            401
          );
        }

        const admin = ctx.supabaseAdmin;

        // Verify permission before performing privileged operations.
        const allowed = await hasManageUsersPermission(
          admin,
          callerId
        );

        if (!allowed) {
          return jsonResponse(
            { error: "You do not have permission to manage users." },
            403
          );
        }

        const body = await req.json();
        const { action } = body;

        // CREATE ACCOUNT
        if (action === "create") {
          const email = String(body.email ?? "")
            .trim()
            .toLowerCase();

          const username = String(body.username ?? "").trim();
          const displayName = String(body.display_name ?? "").trim();
          const password = String(body.password ?? "");
          const role = body.role as AppRole;

          if (!email || !username || !displayName || !password) {
            return jsonResponse(
              { error: "All account fields are required." },
              400
            );
          }

          if (!ALLOWED_ROLES.includes(role)) {
            return jsonResponse(
              { error: "Invalid account role." },
              400
            );
          }

          if (password.length < 8) {
            return jsonResponse(
              { error: "Password must contain at least 8 characters." },
              400
            );
          }

          // Create the actual Supabase Auth account.
          const { data: created, error: createError } =
            await admin.auth.admin.createUser({
              email,
              password,
              email_confirm: true,
              user_metadata: {
                username,
                display_name: displayName,
              },
            });

          if (createError) {
            return jsonResponse(
              { error: createError.message },
              400
            );
          }

          const newUserId = created.user.id;

          // The database trigger already creates the profile
          // and assigns the default staff role.
          // Update that role to the requested role.
          const { error: roleUpdateError } = await admin
            .from("user_roles")
            .update({
              role,
              assigned_by: callerId,
              assigned_at: new Date().toISOString(),
            })
            .eq("user_id", newUserId);

          if (roleUpdateError) {
            // Roll back Auth account if role assignment fails.
            await admin.auth.admin.deleteUser(newUserId);

            return jsonResponse(
              {
                error: `Account created, but role assignment failed: ${roleUpdateError.message}`,
              },
              500
            );
          }

          return jsonResponse({
            success: true,
            message: "User account created successfully.",
            user_id: newUserId,
            role,
          });
        }

        // ACTIVATE / DEACTIVATE ACCOUNT
        if (
          action === "activate" ||
          action === "deactivate"
        ) {
          const userId = String(body.user_id ?? "");

          if (!userId) {
            return jsonResponse(
              { error: "User ID is required." },
              400
            );
          }

          if (userId === callerId) {
            return jsonResponse(
              { error: "You cannot change your own account status." },
              400
            );
          }

          const isActive = action === "activate";

          const { data, error } = await admin
            .from("profiles")
            .update({ is_active: isActive })
            .eq("id", userId)
            .select("id, is_active")
            .maybeSingle();

          if (error) throw error;

          if (!data) {
            return jsonResponse(
              { error: "User profile not found." },
              404
            );
          }

          return jsonResponse({
            success: true,
            message: `User ${isActive ? "activated" : "deactivated"} successfully.`,
            user_id: userId,
            is_active: data.is_active,
          });
        }

        return jsonResponse(
          { error: "Invalid action." },
          400
        );

      } catch (error) {
        console.error("MANAGE USER ERROR:", error);

        return jsonResponse(
          {
            error: error instanceof Error
              ? error.message
              : "An unexpected server error occurred.",
          },
          500
        );
      }
    }
  ),
};
