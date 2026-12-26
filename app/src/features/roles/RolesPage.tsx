import { PageSkeleton } from "../../components/ui/PageSkeleton";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { getSupabaseClient } from "../../lib/supabase";
import { ErrorState } from "../../components/ui/AsyncState";
import { PERMISSIONS, ROLE_LABELS, type AppRole } from "../../types/permissions";
import { queryKeys } from "../../lib/query/queryKeys";

interface RolePermission { role: AppRole; permission_code: string; }

const ROLES: AppRole[] = ["admin", "staff", "finance_staff"];

export default function RolesPage({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const permissionsQuery = useQuery({
    queryKey: queryKeys.rolePermissions,
    queryFn: async () => {
      const { data, error } = await getSupabaseClient().from("role_permissions")
        .select("role, permission_code").order("role");
      if (error) throw error;
      return (data ?? []) as RolePermission[];
    },
  });
  const permissions = permissionsQuery.data ?? [];
  const loading = permissionsQuery.isPending;
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [openRole, setOpenRole] = useState<AppRole | null>(null);
  const [notice, setNotice] = useState("");


  async function toggle(role: AppRole, code: string, enabled: boolean) {
    const key = `${role}:${code}`;
    setSaving(key); setError(""); setNotice("");
    try {
      const client = getSupabaseClient();
      if (enabled) {
        const { error } = await client.from("role_permissions")
          .upsert({ role, permission_code: code }, { onConflict: "role,permission_code" });
        if (error) throw error;
      } else {
        const { error } = await client.from("role_permissions")
          .delete().eq("role", role).eq("permission_code", code);
        if (error) throw error;
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.rolePermissions });
      setNotice(`${ROLE_LABELS[role]} permissions updated.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update role permissions.");
    } finally { setSaving(null); }
  }

  return (
    <section className={embedded ? "roles-page roles-page--embedded" : "page-container roles-page"}>
      {!embedded && <div className="page-heading roles-page__heading"><div><p className="eyebrow">Administration</p><h1>Roles &amp; Permissions</h1><p className="muted">Configure the default access inherited by users assigned to each role.</p></div><Button variant="outline" onClick={() => navigate("/users")}>← Back to User Management</Button></div>}
      <p className="muted roles-page__hint">Changes affect every user with that role unless an individual permission override is set on their account. Super Admin access is protected.</p>
      {error && <div className="ui-alert ui-alert--danger" role="alert">{error}</div>}
      {permissionsQuery.isError && <ErrorState message={permissionsQuery.error.message} onRetry={() => void permissionsQuery.refetch()} retrying={permissionsQuery.isFetching} />}
      {notice && <div className="ui-alert ui-alert--success" role="status">{notice}</div>}
      {loading ? <PageSkeleton bare variant="menu" label="Loading role permissions" /> : (
        <div className="roles-permission-grid">
          {ROLES.map(role => (
            <section key={role} className={`roles-permission-card${openRole === role ? " is-open" : ""}`}>
              <header><h3>{ROLE_LABELS[role]}</h3><span>{permissions.filter(p => p.role === role).length} enabled</span><button type="button" className="roles-permission-card__toggle" aria-expanded={openRole === role} aria-label={`${openRole === role ? "Hide" : "Show"} ${ROLE_LABELS[role]} permissions`} onClick={() => setOpenRole(openRole === role ? null : role)} /></header>
              <div className="roles-permission-list">
                {PERMISSIONS.map(permission => {
                  const checked = permissions.some(p => p.role === role && p.permission_code === permission.code);
                  const key = `${role}:${permission.code}`;
                  return <label className="roles-permission-row" key={permission.code}>
                    <span><strong>{permission.label}</strong><small>{permission.description}</small></span>
                    <input type="checkbox" checked={checked} disabled={saving === key}
                      onChange={event => void toggle(role, permission.code, event.target.checked)}
                      aria-label={`${permission.label} for ${ROLE_LABELS[role]}`} />
                  </label>;
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
