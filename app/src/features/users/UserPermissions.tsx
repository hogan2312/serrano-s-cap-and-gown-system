
import { useEffect, useState } from "react";
import { useNotifications } from "../../components/ui/ToastProvider";
import { Select } from "../../components/ui/Select";
import { getSupabaseClient } from "../../lib/supabase";

import {
  getUserOverrides,
  savePermissionOverride,
  removePermissionOverride,
} from "../../lib/userManagement";

import {
  PERMISSIONS,
  type UserPermissionOverride,
} from "../../types/permissions";

interface Props {
  userId: string;
}

export default function UserPermissions({ userId }: Props) {
  const [overrides, setOverrides] = useState<UserPermissionOverride[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const { notify } = useNotifications();

  async function loadOverrides() {
    setLoading(true);

    try {
      setOverrides(await getUserOverrides(userId));
    } catch (error) {
      console.error(error);
      notify("Unable to load permission overrides.", { type: "danger" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverrides();
  }, [userId]);

  async function setOverride(
    permission: (typeof PERMISSIONS)[number]["code"],
    value: boolean | null
  ) {
    setSaving(permission);

    try {
      if (value === null) {
        await removePermissionOverride(userId, permission);
      } else {
        const client = getSupabaseClient();
        const { data, error } = await client.auth.getUser();

        if (error) throw error;
        if (!data.user) throw new Error("Not signed in.");

        await savePermissionOverride(
          userId,
          permission,
          value,
          data.user.id
        );
      }

      await loadOverrides();
      notify(value === null ? "Permission override removed. The role default now applies." : "Permission override saved.");
    } catch (error) {
      console.error("PERMISSION OVERRIDE ERROR:", error);
      notify(error instanceof Error ? error.message : "Unable to save permission override.", { type: "danger" });
    } finally {
      setSaving(null);
    }
  }

  if (loading) return <p>Loading permissions...</p>;

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">
          Permission Overrides
        </h2>
        <p className="text-sm text-gray-500">
          Override the permissions inherited from the user's role.
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3">Permission</th>
              <th className="px-4 py-3">Override</th>
            </tr>
          </thead>

          <tbody>
            {PERMISSIONS.map((permission) => {
              const override = overrides.find(
                (item) => item.permission_code === permission.code
              );

              return (
                <tr key={permission.code} className="border-t">
                  <td className="px-4 py-3">
                    <p className="font-medium">{permission.label}</p>
                    <p className="text-xs text-gray-500">
                      {permission.description}
                    </p>
                  </td>

                  <td className="px-4 py-3">
                    <Select
                      disabled={saving === permission.code}
                      value={
                        override
                          ? override.is_granted
                            ? "allow"
                            : "deny"
                          : "default"
                      }
                      onChange={(event) => {
                        const value = event.target.value;
                        void setOverride(
                          permission.code,
                          value === "default" ? null : value === "allow"
                        );
                      }}
                      aria-label={`Override for ${permission.label}`}
                    >
                      <option value="default">Use role default</option>
                      <option value="allow">Allow</option>
                      <option value="deny">Deny</option>
                    </Select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
