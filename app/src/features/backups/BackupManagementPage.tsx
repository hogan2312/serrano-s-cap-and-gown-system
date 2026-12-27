import { PageSkeleton } from "../../components/ui/PageSkeleton";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DataTable } from "../../components/ui/DataTable";
import { ErrorState } from "../../components/ui/AsyncState";
import { Input } from "../../components/ui/Input";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { useNotifications } from "../../lib/toast";
import { settingsKey, useAppSettings } from "../../hooks/useAppSettings";
import { formatDateTime } from "../../lib/appConfig";
import { errorText, rpc } from "../settings/settings.api";
import { BackupDialogs, type BackupDialog } from "./BackupDialogs";
import { backupAction, formatSize, isActive, loadBackups, nextScheduledBackup, TYPE_LABELS, type BackupRun } from "./backups.api";

const STATUS = {
  completed: ["success", "Completed"], failed: ["danger", "Failed"], in_progress: ["pending", "In progress"],
} as const;
const KIND_LABELS = { backup: "Backup", verify: "Verification", restore: "Restore" };

export default function BackupManagementPage() {
  const queryClient = useQueryClient();
  const { notify } = useNotifications();
  const backups = useQuery({
    queryKey: ["backups"],
    queryFn: loadBackups,
    staleTime: 0,
    refetchInterval: (query) => (isActive(query.state.data?.operation) ? 4000 : 30_000),
  });
  const settings = useAppSettings();
  const [dialog, setDialog] = useState<BackupDialog>(null);
  const [preUpdate, setPreUpdate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retention, setRetention] = useState<string | null>(null);
  const wasActive = useRef<string | null>(null);

  const runs = backups.data?.runs ?? [];
  const names = backups.data?.names ?? {};
  const operation = backups.data?.operation;
  const active = isActive(operation);
  const completed = runs.filter((run) => run.status === "completed");
  const last = completed[0];
  const stale = !backups.isPending && (!last || Date.now() - new Date(last.created_at).getTime() > 26 * 3_600_000);
  const showOperation = operation && (active || Date.now() - new Date(operation.updated_at).getTime() < 15 * 60_000);
  const savedRetention = settings.data?.backup?.value.retention_days ?? 30;

  // Announce the outcome, and reload everything after a successful restore.
  useEffect(() => {
    if (!operation) return;
    if (isActive(operation)) { wasActive.current = operation.id; return; }
    if (wasActive.current !== operation.id) return;
    wasActive.current = null;
    const ok = operation.status === "succeeded";
    notify(operation.message ?? `${KIND_LABELS[operation.kind]} ${operation.status}.`, { type: ok ? "success" : "danger" });
    if (ok && operation.kind === "restore") void queryClient.invalidateQueries();
  }, [operation, notify, queryClient]);

  async function perform(action: () => Promise<unknown>, success?: string) {
    setBusy(true);
    try {
      await action();
      if (success) notify(success);
      setDialog(null);
    } catch (error) {
      notify(errorText(error), { type: "danger" });
    } finally {
      setBusy(false);
      setPreUpdate(false);
      await queryClient.invalidateQueries({ queryKey: ["backups"] });
    }
  }

  const download = (run: BackupRun) => void perform(async () => {
    const { url, filename } = await backupAction<{ url: string; filename: string }>("download", { backup_id: run.id });
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  });

  const saveRetention = () => perform(async () => {
    await rpc("save_system_settings", {
      p_key: "backup",
      p_value: { retention_days: Number(retention) },
      p_expected_updated_at: settings.data?.backup?.updated_at,
    });
    setRetention(null);
    await queryClient.invalidateQueries({ queryKey: settingsKey });
  }, "Retention rule saved.");

  if (backups.isPending) return <div className="page-container admin-module-page"><PageSkeleton variant="stats" label="Loading backups" /></div>;

  return (
    <div className="page-container admin-module-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>Backup Management</h1>
          <p className="muted">Protect SCAG’s database and recover it when needed.</p>
        </div>
        <div className="admin-actions">
          <Button variant="outline" disabled={busy || active} onClick={() => setPreUpdate(true)}>Pre-update backup</Button>
          <Button disabled={busy || active} onClick={() => void perform(() => backupAction("create", { backup_type: "manual" }), "Backup started.")}>+ Create backup</Button>
        </div>
      </div>

      {backups.isError && <ErrorState message={backups.error.message} onRetry={() => void backups.refetch()} retrying={backups.isFetching} />}
      {stale && !backups.isError && <div className="ui-alert ui-alert--danger" role="alert">{last ? "The last successful backup is more than 26 hours old." : "There is no successful backup yet."}</div>}

      {showOperation && (
        <Card className="admin-card backup-progress" aria-live="polite">
          <div className="admin-card__head">
            <h2>{KIND_LABELS[operation.kind]}</h2>
            <StatusBadge status={active ? "pending" : operation.status === "succeeded" ? "success" : "danger"}>{operation.status}</StatusBadge>
          </div>
          <p>{active ? operation.step : operation.message}</p>
          <progress max={100} value={operation.progress} aria-label={`${KIND_LABELS[operation.kind]} progress`} />
          <small className="muted">Requested by {operation.requested_by ? names[operation.requested_by] ?? "Administrator" : "Schedule"} · {formatDateTime(operation.created_at)}{active ? " · This usually takes a few minutes." : ""}</small>
        </Card>
      )}

      <div className="backup-stats">
        <Card><span>Total backups</span><strong>{runs.length}</strong><small>{completed.length} completed</small></Card>
        <Card><span>Last successful</span><strong>{last ? formatDateTime(last.created_at) : "None"}</strong><small>{last ? TYPE_LABELS[last.backup_type] : "—"}</small></Card>
        <Card><span>Next scheduled</span><strong>{formatDateTime(nextScheduledBackup())}</strong><small>Daily · automatic</small></Card>
        <Card><span>Storage used</span><strong>{formatSize(completed.reduce((sum, r) => sum + (r.size_bytes ?? 0), 0))}</strong><small>Latest: {formatSize(last?.size_bytes ?? null)}</small></Card>
      </div>

      <DataTable<BackupRun>
        rowKey={(run) => run.id}
        data={runs}
        loading={backups.isPending}
        loadingMessage="Loading backups..."
        emptyMessage="No backups yet."
        renderMobileRow={(run) => (
          <article className="compact-row">
            <div>
              <strong>{formatDateTime(run.created_at)}</strong>
              <span>{TYPE_LABELS[run.backup_type]} <StatusBadge status={STATUS[run.status][0]}>{STATUS[run.status][1]}</StatusBadge></span>
            </div>
            <Button variant="outline" onClick={() => setDialog({ type: "details", run })}>Manage</Button>
          </article>
        )}
        columns={[
          { key: "date", header: "Date & time", render: (run) => <strong>{formatDateTime(run.created_at)}</strong> },
          { key: "type", header: "Type", render: (run) => TYPE_LABELS[run.backup_type] },
          { key: "destination", header: "Destination", render: (run) => (run.downloaded_at ? "Cloud + Local" : "Cloud") },
          { key: "size", header: "Size", render: (run) => formatSize(run.size_bytes) },
          { key: "status", header: "Status", render: (run) => <StatusBadge status={STATUS[run.status][0]}>{STATUS[run.status][1]}</StatusBadge> },
          { key: "verified", header: "Integrity", render: (run) => <StatusBadge status={run.verification_status === "passed" ? "success" : run.verification_status === "failed" ? "danger" : "inactive"}>{run.verification_status === "passed" ? "Verified" : run.verification_status === "failed" ? "Failed" : "Unverified"}</StatusBadge> },
          { key: "actions", header: "Actions", render: (run) => <Button variant="outline" onClick={() => setDialog({ type: "details", run })}>Manage</Button> },
        ]}
      />

      <Card className="admin-card">
        <h2>Retention</h2>
        <p className="muted">Completed backups older than this are removed after the daily run. The seven newest are always kept.</p>
        <form className="admin-inline admin-inline--short" onSubmit={(e) => { e.preventDefault(); void saveRetention(); }}>
          <Input type="number" min={7} max={365} required aria-label="Retention in days" value={retention ?? String(savedRetention)} onChange={(e) => setRetention(e.target.value)} />
          <span>days</span>
          <Button type="submit" disabled={busy || retention === null || retention === String(savedRetention)}>Save</Button>
        </form>
      </Card>

      <BackupDialogs
        dialog={dialog} names={names} busy={busy} locked={active} setDialog={setDialog}
        onDownload={download}
        onVerify={(run) => void perform(() => backupAction("verify", { backup_id: run.id }), "Verification started.")}
        onRestore={(run) => void perform(() => backupAction("restore", { backup_id: run.id, confirmation: "RESTORE" }), "Restore started.")}
        onDelete={(run) => void perform(() => backupAction("delete", { backup_id: run.id }), "Backup deleted.")}
      />
      <ConfirmDialog open={preUpdate} title="Create a pre-update backup?" message="Do this before a deployment, database migration or bulk deletion. Wait until it shows Verified before you continue."
        confirmLabel="Create backup" loading={busy} onCancel={() => setPreUpdate(false)}
        onConfirm={() => void perform(() => backupAction("create", { backup_type: "pre_update" }), "Pre-update backup started.")} />
    </div>
  );
}
