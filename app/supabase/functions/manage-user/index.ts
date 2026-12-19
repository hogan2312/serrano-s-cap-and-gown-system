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


async function getTargetRole(admin: any, userId: string): Promise<string | null> {
  const { data, error } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return data?.role ?? null;
}

async function canManageTarget(
  admin: any,
  callerId: string,
  targetUserId: string
): Promise<boolean> {
  if (callerId === targetUserId) return true;
  const targetRole = await getTargetRole(admin, targetUserId);
  if (!targetRole) return false;

  // Only a Super Admin may inspect or modify another Super Admin account.
  if (targetRole === "super_admin") {
    const callerRole = await getTargetRole(admin, callerId);
    return callerRole === "super_admin";
  }

  return true;
}

async function writeAuditLog(
  admin: any,
  entry: {
    actor_id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    before_data?: Record<string, unknown> | null;
    after_data?: Record<string, unknown> | null;
  }
) {
  const { error } = await admin.from("activity_logs").insert({
    actor_id: entry.actor_id,
    action: entry.action,
    entity_type: entry.entity_type,
    entity_id: entry.entity_id,
    before_data: entry.before_data ?? null,
    after_data: entry.after_data ?? null,
  });

  if (error) {
    throw new Error(`The operation succeeded but its audit record could not be saved: ${error.message}`);
  }
}

export default {
  fetch: withSupabase(
    { auth: "user" },
    async (req, ctx) => {
      try {
        if (req.method !== "POST") {
          return jsonResponse({ error: "Method not allowed." }, 405);
        }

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

        // FETCH A USER'S EMAIL FROM SUPABASE AUTH
        if (action === "get-email") {
          const userId = String(body.user_id ?? "").trim();

          if (!userId) {
            return jsonResponse({ error: "User ID is required." }, 400);
          }
          if (!(await canManageTarget(admin, callerId, userId))) {
            return jsonResponse({ error: "Only a Super Admin can access another Super Admin account." }, 403);
          }

          const { data: target, error: targetError } =
            await admin.auth.admin.getUserById(userId);

          if (targetError) {
            return jsonResponse({ error: targetError.message }, 400);
          }

          if (!target.user) {
            return jsonResponse({ error: "User account not found." }, 404);
          }

          return jsonResponse({
            success: true,
            user_id: userId,
            email: target.user.email ?? "",
          });
        }

        // UPDATE A USER'S EMAIL IN SUPABASE AUTH
        if (action === "update-email") {
          const userId = String(body.user_id ?? "").trim();
          const email = String(body.email ?? "").trim().toLowerCase();

          if (!userId) {
            return jsonResponse({ error: "User ID is required." }, 400);
          }
          if (!(await canManageTarget(admin, callerId, userId))) {
            return jsonResponse({ error: "Only a Super Admin can modify another Super Admin account." }, 403);
          }

          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return jsonResponse({ error: "Enter a valid email address." }, 400);
          }

          const { data: target, error: targetError } =
            await admin.auth.admin.getUserById(userId);

          if (targetError) {
            return jsonResponse({ error: targetError.message }, 400);
          }

          if (!target.user) {
            return jsonResponse({ error: "User account not found." }, 404);
          }

          const previousEmail = target.user.email ?? "";
          if (previousEmail.toLowerCase() === email) {
            return jsonResponse({
              success: true,
              message: "Email address is already up to date.",
              user_id: userId,
              email,
            });
          }

          const { data: updated, error: updateError } =
            await admin.auth.admin.updateUserById(userId, {
              email,
              email_confirm: true,
            });

          if (updateError) {
            return jsonResponse({ error: updateError.message }, 400);
          }

          try {
            await writeAuditLog(admin, {
              actor_id: callerId,
              action: "USER_EMAIL_UPDATED",
              entity_type: "profiles",
              entity_id: userId,
              before_data: { email: previousEmail },
              after_data: { email: updated.user.email ?? email },
            });
          } catch (auditError) {
            // The Auth email update has already succeeded. Do not silently
            // claim it was rolled back if the audit insert fails.
            console.error("EMAIL UPDATED BUT AUDIT LOG FAILED:", auditError);
            return jsonResponse({
              success: true,
              warning: "The email was updated, but the activity log could not be saved. Contact a system administrator.",
              user_id: userId,
              email: updated.user.email ?? email,
            });
          }

          return jsonResponse({
            success: true,
            message: "User email updated successfully.",
            user_id: userId,
            email: updated.user.email ?? email,
          });
        }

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

          const callerRole = await getTargetRole(admin, callerId);
          if (role === "admin" && callerRole !== "super_admin") {
            return jsonResponse(
              { error: "Only a Super Admin can create an Admin account." },
              403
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
          const { data: assignedRole, error: roleUpdateError } = await admin
            .from("user_roles")
            .update({
              role,
              assigned_by: callerId,
              assigned_at: new Date().toISOString(),
            })
            .eq("user_id", newUserId)
            .select("role")
            .maybeSingle();

          if (roleUpdateError || !assignedRole || assignedRole.role !== role) {
            // Roll back Auth account if role assignment fails.
            await admin.auth.admin.deleteUser(newUserId);

            return jsonResponse(
              {
                error: `Account created, but role assignment could not be verified: ${roleUpdateError?.message ?? "No matching role record was updated."}`,
              },
              500
            );
          }

          try {
            await writeAuditLog(admin, {
              actor_id: callerId,
              action: "USER_CREATED",
              entity_type: "profiles",
              entity_id: newUserId,
              after_data: {
                username,
                display_name: displayName,
                role,
              },
            });
          } catch (auditError) {
            // Keep account creation and its audit record consistent.
            await admin.auth.admin.deleteUser(newUserId);
            throw auditError;
          }

          return jsonResponse({
            success: true,
            message: "User account created successfully.",
            user_id: newUserId,
            role,
          });
        }

        // CHANGE ANOTHER USER'S PASSWORD
        if (action === "change-password") {
          const userId = String(body.user_id ?? "");
          const password = String(body.password ?? "");

          if (!userId) {
            return jsonResponse({ error: "User ID is required." }, 400);
          }
          if (userId === callerId) {
            return jsonResponse({ error: "Use the self-service password reset flow to change your own password." }, 400);
          }
          if (password.length < 8) {
            return jsonResponse({ error: "Password must contain at least 8 characters." }, 400);
          }

          const { data: targetProfile, error: targetProfileError } = await admin
            .from("profiles")
            .select("id, display_name")
            .eq("id", userId)
            .maybeSingle();
          if (targetProfileError) throw targetProfileError;
          if (!targetProfile) {
            return jsonResponse({ error: "User profile not found." }, 404);
          }
          if (!(await canManageTarget(admin, callerId, userId))) {
            return jsonResponse({ error: "Only a Super Admin can modify another Super Admin account." }, 403);
          }

          const { data: targetRole, error: targetRoleError } = await admin
            .from("user_roles")
            .select("role")
            .eq("user_id", userId)
            .maybeSingle();
          if (targetRoleError) throw targetRoleError;
          if (targetRole?.role === "super_admin") {
            const { data: callerRole, error: callerRoleError } = await admin
              .from("user_roles")
              .select("role")
              .eq("user_id", callerId)
              .maybeSingle();
            if (callerRoleError) throw callerRoleError;
            if (callerRole?.role !== "super_admin") {
              return jsonResponse({ error: "Only a Super Admin can change another Super Admin's password." }, 403);
            }
          }

          const { error: passwordError } = await admin.auth.admin.updateUserById(userId, { password });
          if (passwordError) {
            return jsonResponse({ error: passwordError.message }, 400);
          }

          // Do not include the password or any password-derived value in the audit log.
          try {
            await writeAuditLog(admin, {
              actor_id: callerId,
              action: "USER_PASSWORD_CHANGED",
              entity_type: "profiles",
              entity_id: userId,
              after_data: { password_changed: true, method: "admin_reset" },
            });
          } catch (auditError) {
            console.error("PASSWORD CHANGED BUT AUDIT LOG FAILED:", auditError);
            return jsonResponse({
              success: true,
              warning: "The password was changed, but the activity log could not be saved. Contact a system administrator.",
              user_id: userId,
            });
          }

          return jsonResponse({
            success: true,
            message: `Password changed for ${targetProfile.display_name}.`,
            user_id: userId,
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

          const { data: currentProfile, error: currentProfileError } = await admin
            .from("profiles")
            .select("id, is_active")
            .eq("id", userId)
            .maybeSingle();

          if (currentProfileError) throw currentProfileError;
          if (!currentProfile) {
            return jsonResponse({ error: "User profile not found." }, 404);
          }
          if (!(await canManageTarget(admin, callerId, userId))) {
            return jsonResponse({ error: "Only a Super Admin can modify another Super Admin account." }, 403);
          }

          if (currentProfile.is_active === isActive) {
            return jsonResponse({
              success: true,
              message: `User is already ${isActive ? "active" : "inactive"}.`,
              user_id: userId,
              is_active: isActive,
            });
          }

          const { data, error } = await admin
            .from("profiles")
            .update({ is_active: isActive })
            .eq("id", userId)
            .select("id, is_active")
            .maybeSingle();

          if (error) throw error;
          if (!data) {
            return jsonResponse({ error: "User profile not found." }, 404);
          }

          try {
            await writeAuditLog(admin, {
              actor_id: callerId,
              action: isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
              entity_type: "profiles",
              entity_id: userId,
              before_data: { is_active: currentProfile.is_active },
              after_data: { is_active: data.is_active },
            });
          } catch (auditError) {
            // Revert the status change if its audit record cannot be persisted.
            await admin.from("profiles")
              .update({ is_active: currentProfile.is_active })
              .eq("id", userId);
            throw auditError;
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
