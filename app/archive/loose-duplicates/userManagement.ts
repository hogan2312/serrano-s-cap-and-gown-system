import { supabase } from "./supabase";
import type {
  AppRole,
  UserProfile,
  UserPermissionOverride,
  PermissionCode,
} from "../types/permissions";

/**
 * Returns the configured Supabase client or throws a clear configuration error.
 */
function getSupabase() {
  if (!supabase) {
    throw new Error("Supabase is not configured. Check your environment variables.");
  }

  return supabase;
}

/**
 * Loads user profiles and their roles.
 * Explicitly selects the user_id relationship because user_roles also has
 * an assigned_by foreign key pointing to profiles.
 */
export async function getUsers(): Promise<UserProfile[]> {
  const client = getSupabase();

  const { data, error } = await client
    .from("profiles")
    .select(`
      id,
      username,
      display_name,
      is_active,
      created_at,
      updated_at,
      user_roles!user_roles_user_id_fkey(role)
    `)
    .order("display_name", { ascending: true });

  if (error) {
    throw new Error(`Unable to load users (${error.code}): ${error.message}`);
  }

  return (data ?? []).map((user: any) => {
    // PostgREST may represent a one-to-one relationship as an object.
    // Handle either object or array so the role is read reliably.
    const roleRelation = user.user_roles;
    const roleRecord = Array.isArray(roleRelation)
      ? roleRelation[0]
      : roleRelation;

    return {
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      // Auth emails are not stored in profiles; avoid querying a nonexistent column.
      email: "",
      is_active: user.is_active,
      created_at: user.created_at,
      updated_at: user.updated_at,
      role: roleRecord?.role,
    };
  });
}

/** Loads a user's sign-in email from Supabase Auth through the privileged Edge Function. */
export async function getManagedUserEmail(userId: string): Promise<string> {
  const client = getSupabase();
  const { data, error } = await client.functions.invoke("manage-user", {
    body: { action: "get-email", user_id: userId },
  });
  if (error) {
    let detail = error.message;
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try { const payload = await context.clone().json(); detail = payload?.error || payload?.message || detail; } catch { /* keep default */ }
      detail = `HTTP ${context.status}: ${detail}`;
    }
    throw new Error(`Unable to load account email: ${detail}`);
  }
  if (data?.error) throw new Error(data.error);
  return String(data?.email ?? "");
}

/**
 * Updates the editable profile fields for a user.
 */
export async function updateUserProfile(
  userId: string,
  values: Pick<UserProfile, "username" | "display_name"> & { email: string }
) {
  const client = getSupabase();

  if (!userId) {
    throw new Error("A user ID is required.");
  }

  const username = values.username.trim();
  const displayName = values.display_name.trim();
  const email = values.email.trim().toLowerCase();

  if (!username || !displayName) {
    throw new Error("Username and display name are required.");
  }

  // Email is optional because profiles do not contain an email column. When
  // supplied, update it only in Supabase Auth through the privileged function.
  if (email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Enter a valid email address.");
    }
    const { data: authResult, error: authError } = await client.functions.invoke("manage-user", {
      body: { action: "update-email", user_id: userId, email },
    });
    if (authError) {
      let detail = authError.message;
      const context = (authError as { context?: unknown }).context;
      if (context instanceof Response) {
        try { const payload = await context.clone().json(); detail = payload?.error || payload?.message || detail; } catch { /* use default */ }
        detail = `HTTP ${context.status}: ${detail}`;
      }
      throw new Error(`Unable to update account email: ${detail}`);
    }
    if (authResult?.error) throw new Error(`Unable to update account email: ${authResult.error}`);
  }

  const { data, error } = await client
    .from("profiles")
    .update({
      username,
      display_name: displayName,
    })
    .eq("id", userId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to update user profile (${error.code}): ${error.message}`);
  }

  if (!data) {
    throw new Error(
      "The profile was not updated. The user may not exist, or your account may not have permission to update it."
    );
  }

  return data;
}

/**
 * Updates a user's role.
 * The database RLS policy still enforces system.manage_users permission.
 */
export async function updateUserRole(
  userId: string,
  role: AppRole,
  assignedBy: string
) {
  const client = getSupabase();

  if (!userId) {
    throw new Error("A user ID is required.");
  }

  if (!assignedBy) {
    throw new Error("The ID of the account assigning this role is missing. Please sign in again.");
  }

  if (!["admin", "staff", "finance_staff"].includes(role)) {
    throw new Error("Invalid role. Only Admin, Staff, and Finance Staff can be assigned here.");
  }

  // Confirm that the current session matches the actor passed by the page.
  const {
    data: { user: currentUser },
    error: authError,
  } = await client.auth.getUser();

  if (authError || !currentUser) {
    throw new Error("Your session is invalid or expired. Please sign in again.");
  }

  if (currentUser.id !== assignedBy) {
    throw new Error("The role assignment account does not match the signed-in user. Refresh and try again.");
  }

  const { data, error } = await client
    .from("user_roles")
    .update({
      role,
      assigned_by: currentUser.id,
      assigned_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    .select("user_id, role, assigned_by, assigned_at")
    .maybeSingle();

  if (error) {
    throw new Error(`Role update failed (${error.code}): ${error.message}`);
  }

  if (!data) {
    throw new Error(
      "No role was updated. Check that the target user exists and your account has the system.manage_users permission."
    );
  }

  return data;
}

/**
 * Loads permission overrides assigned to a user.
 */
export async function getUserOverrides(
  userId: string
): Promise<UserPermissionOverride[]> {
  const client = getSupabase();

  if (!userId) {
    throw new Error("A user ID is required.");
  }

  const { data, error } = await client
    .from("user_permission_overrides")
    .select("*")
    .eq("user_id", userId)
    .order("permission_code", { ascending: true });

  if (error) {
    throw new Error(`Unable to load permission overrides (${error.code}): ${error.message}`);
  }

  return (data ?? []) as UserPermissionOverride[];
}

/**
 * Creates or updates a user's permission override.
 */
export async function savePermissionOverride(
  userId: string,
  permission: PermissionCode,
  granted: boolean,
  setBy: string
) {
  const client = getSupabase();

  if (!userId || !setBy) {
    throw new Error("Both the target user and assigning user are required.");
  }

  const {
    data: { user: currentUser },
    error: authError,
  } = await client.auth.getUser();

  if (authError || !currentUser) {
    throw new Error("Your session is invalid or expired. Please sign in again.");
  }

  if (currentUser.id !== setBy) {
    throw new Error("The assigning user does not match the signed-in account. Refresh and try again.");
  }

  const { data, error } = await client
    .from("user_permission_overrides")
    .upsert(
      {
        user_id: userId,
        permission_code: permission,
        is_granted: granted,
        set_by: currentUser.id,
      },
      { onConflict: "user_id,permission_code" }
    )
    .select("*")
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to save permission override (${error.code}): ${error.message}`);
  }

  if (!data) {
    throw new Error(
      "The permission override was not saved. Check that your account has system.manage_users permission."
    );
  }

  return data as UserPermissionOverride;
}

/**
 * Removes a user's permission override.
 */
export async function removePermissionOverride(
  userId: string,
  permission: PermissionCode
) {
  const client = getSupabase();

  if (!userId) {
    throw new Error("A user ID is required.");
  }

  const { data, error } = await client
    .from("user_permission_overrides")
    .delete()
    .eq("user_id", userId)
    .eq("permission_code", permission)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to remove permission override (${error.code}): ${error.message}`);
  }

  if (!data) {
    throw new Error(
      "No permission override was removed. It may not exist, or your account may not have permission to manage it."
    );
  }

  return data;
}

/**
 * Creates an Auth account through the manage-user Edge Function.
 * The service-role key must remain inside the Edge Function, never in this file.
 */
export async function createUserAccount(data: {
  email: string;
  username: string;
  display_name: string;
  password: string;
  role: "admin" | "staff" | "finance_staff";
}) {
  const client = getSupabase();

  const email = data.email.trim().toLowerCase();
  const username = data.username.trim();
  const displayName = data.display_name.trim();

  if (!email || !username || !displayName || !data.password) {
    throw new Error("Email, username, display name, and password are required.");
  }

  const { data: result, error } = await client.functions.invoke("manage-user", {
    body: {
      action: "create",
      ...data,
      email,
      username,
      display_name: displayName,
    },
  });

  if (error) {
    // Supabase FunctionsHttpError may contain the Edge Function response body.
    // Include it so the UI shows the actual server-side reason instead of only
    // the generic "non-2xx status code" message.
    let serverMessage = error.message;
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try {
        const payload = await context.clone().json();
        serverMessage = payload?.error || payload?.message || payload?.detail || serverMessage;
      } catch {
        try {
          const bodyText = await context.clone().text();
          if (bodyText) serverMessage = bodyText;
        } catch {
          // Keep the original Supabase error message when the body is unavailable.
        }
      }
      serverMessage = `HTTP ${context.status}: ${serverMessage}`;
    }
    throw new Error(`Unable to create user: ${serverMessage}`);
  }

  if (result?.error) {
    throw new Error(`Unable to create user: ${result.error}`);
  }

  return result;
}

/**
 * Activates or deactivates a user through the manage-user Edge Function.
 */
export async function setUserActiveStatus(userId: string, isActive: boolean) {
  const client = getSupabase();

  if (!userId) {
    throw new Error("A user ID is required.");
  }

  const { data, error } = await client.functions.invoke("manage-user", {
    body: {
      action: isActive ? "activate" : "deactivate",
      user_id: userId,
    },
  });

  if (error) {
    throw new Error(`Unable to ${isActive ? "activate" : "deactivate"} user: ${error.message}`);
  }

  if (data?.error) {
    throw new Error(`Unable to update user status: ${data.error}`);
  }

  return data;
}


/**
 * Changes another user's password through the privileged manage-user Edge Function.
 * The Supabase service-role credential never leaves the server.
 */
export async function changeManagedUserPassword(userId: string, password: string) {
  const client = getSupabase();

  if (!userId) throw new Error("A user ID is required.");
  if (password.length < 8) throw new Error("Password must contain at least 8 characters.");

  const { data, error } = await client.functions.invoke("manage-user", {
    body: { action: "change-password", user_id: userId, password },
  });

  if (error) {
    let serverMessage = error.message;
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try {
        const payload = await context.clone().json();
        serverMessage = payload?.error || payload?.message || serverMessage;
      } catch { /* Keep the original function error. */ }
      serverMessage = `HTTP ${context.status}: ${serverMessage}`;
    }
    throw new Error(`Unable to change password: ${serverMessage}`);
  }

  if (data?.error) throw new Error(`Unable to change password: ${data.error}`);
  return data;
}
