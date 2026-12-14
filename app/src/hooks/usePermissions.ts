
import { useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "../lib/supabase";

import {
  PERMISSIONS,
  type PermissionCode,
} from "../types/permissions";

export function usePermissions() {
  const [permissions, setPermissions] = useState<PermissionCode[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshPermissions = useCallback(async () => {
    setLoading(true);

    try {
      const client = getSupabaseClient();

      const { data: sessionData, error: sessionError } =
        await client.auth.getUser();

      if (sessionError) throw sessionError;

      if (!sessionData.user) {
        setPermissions([]);
        return;
      }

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

      setPermissions(
        checks.filter(
          (code): code is PermissionCode => code !== null
        )
      );
    } catch (error) {
      console.error("Permission loading failed:", error);
      setPermissions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPermissions();
  }, [refreshPermissions]);

  const hasPermission = useCallback(
    (permission: PermissionCode) =>
      permissions.includes(permission),
    [permissions]
  );

  return {
    permissions,
    loading,
    hasPermission,
    refreshPermissions,
  };
}
