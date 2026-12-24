import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/AsyncState";
import { useNotifications } from "../../components/ui/ToastProvider";
import { formatDateTime } from "../../lib/appConfig";
import { PERMISSIONS, type ActivityLog, type PermissionCode } from "../../types/permissions";
import { getChanges, readable } from "../activity/activity.utils";
import { errorText, rpc } from "./settings.api";

type Access = { can_edit: boolean; grants: { role: string; code: string }[] };
type HistoryEntry = Pick<ActivityLog, "id" | "action" | "before_data" | "after_data" | "occurred_at"> & { actor: string };

const ADMIN_CODES: PermissionCode[] = ["system.manage_configuration", "system.manage_users", "recovery.manage", "audit.read"];

export function SecurityTab() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const access = useQuery({ queryKey: ["admin-access"], queryFn: () => rpc<Access>("get_admin_access") });
  const history = useQuery({ queryKey: ["settings-history"], queryFn: () => rpc<HistoryEntry[]>("get_settings_history"), staleTime: 0 });
  const [pending, setPending] = useState<{ code: PermissionCode; label: string; grant: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function apply() {
    if (!pending) return;
    setBusy(true);
    try {
      await rpc("set_admin_permission", { p_code: pending.code, p_granted: pending.grant });
      notify("Permission updated.");
      await Promise.all(["admin-access", "settings-history", "role-permissions"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    } catch (error) {
      notify(errorText(error), { type: "danger" });
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  return (
    <div className="admin-stack">
      <Card className="admin-card">
        <h2>Administrative functions</h2>
        <p className="muted">Super Admin always has full access. Staff and Finance Staff have no system configuration access.{access.data && !access.data.can_edit ? " Only a Super Admin can change these." : ""}</p>
        {access.isPending ? <LoadingState /> : access.isError ? <ErrorState message={access.error.message} onRetry={() => void access.refetch()} /> : (
          <div className="admin-checks admin-checks--stack">
            {PERMISSIONS.filter((p) => ADMIN_CODES.includes(p.code)).map((permission) => {
              const granted = access.data.grants.some((g) => g.role === "admin" && g.code === permission.code);
              return (
                <label className="admin-check" key={permission.code}>
                  <input type="checkbox" checked={granted} disabled={!access.data.can_edit || busy}
                    onChange={(e) => setPending({ code: permission.code, label: permission.label, grant: e.target.checked })} />
                  <span><strong>Admin · {permission.label}</strong><small>{permission.description}</small></span>
                </label>
              );
            })}
          </div>
        )}
        <div className="admin-actions admin-actions--start">
          <Button variant="outline" onClick={() => navigate("/role-permissions")}>All role permissions →</Button>
        </div>
      </Card>

      <Card className="admin-card">
        <h2>Configuration change history</h2>
        <p className="muted">Who changed what, and when (latest 50).</p>
        {history.isPending ? <LoadingState /> : history.isError ? <ErrorState message={history.error.message} onRetry={() => void history.refetch()} />
          : !history.data.length ? <EmptyState title="No changes recorded yet" /> : (
            <ul className="admin-history">
              {history.data.map((entry) => (
                <li key={String(entry.id)}>
                  <div><strong>{entry.actor}</strong><time dateTime={entry.occurred_at}>{formatDateTime(entry.occurred_at)}</time></div>
                  <span>{readable(entry.action.toLowerCase())}</span>
                  <small>{getChanges({ ...entry, action: "update" } as unknown as ActivityLog).map((c) => `${c.label}: ${c.from} → ${c.to}`).join(" · ")
                    || Object.entries(entry.after_data ?? {}).map(([k, v]) => `${readable(k)}: ${String(v)}`).join(" · ")}</small>
                </li>
              ))}
            </ul>
          )}
      </Card>

      <ConfirmDialog open={Boolean(pending)} title={`${pending?.grant ? "Grant" : "Remove"} ${pending?.label ?? ""}?`}
        message="This changes what every Admin account can do." variant={pending?.grant ? "primary" : "danger"}
        loading={busy} onCancel={() => setPending(null)} onConfirm={() => void apply()} />
    </div>
  );
}
