import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { getSupabaseClient } from "../lib/supabase";
import { PERMISSIONS, type PermissionCode } from "../types/permissions";

async function fetchCurrentUserPermissions(
  userId: string
): Promise<PermissionCode[]> {
  if (!userId) return [];

  const client = getSupabaseClient();

  const checks = await Promise.all(
    PERMISSIONS.map(async ({ code }) => {
      const { data, error } = await client.rpc(
        "current_user_has_permission",
        { requested_permission: code }
      );

      if (error) throw error;
      return data === true ? code : null;
    })
  );

  return checks.filter((code): code is PermissionCode => code !== null);
}

export function usePermissions(userId?: string | null) {
  const query = useQuery({
    queryKey: ["role-permissions", userId ?? "anonymous"],
    queryFn: async () => {
      if (userId) {
        return fetchCurrentUserPermissions(userId);
      }

      const client = getSupabaseClient();
      const { data: sessionData, error: sessionError } =
        await client.auth.getUser();

      if (sessionError) throw sessionError;
      if (!sessionData.user) return [];

      return fetchCurrentUserPermissions(sessionData.user.id);
    },
    staleTime: 60_000,
    retry: 1,
  });

  const permissions = query.data ?? [];

  const hasPermission = useCallback(
    (permission: PermissionCode) => permissions.includes(permission),
    [permissions]
  );

  const refreshPermissions = useCallback(async () => {
    await query.refetch();
  }, [query]);

  return {
    permissions,
    loading: query.isLoading,
    hasPermission,
    refreshPermissions,
  };
}