import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Modal } from "../../components/ui/Modal";
import { formatDate, formatDateTime, formatTime } from "../../lib/appConfig";
import { formatSize, TYPE_LABELS, type BackupRun } from "./backups.api";

export type BackupDialog = { type: "details" | "restore" | "delete"; run: BackupRun } | null;

type Props = {
  dialog: BackupDialog;
  names: Record<string, string>;
  busy: boolean;
  locked: boolean;
  setDialog: (dialog: BackupDialog) => void;
  onDownload: (run: BackupRun) => void;
  onVerify: (run: BackupRun) => void;
  onRestore: (run: BackupRun) => void;
  onDelete: (run: BackupRun) => void;
};

export function BackupDialogs({ dialog, names, busy, locked, setDialog, onDownload, onVerify, onRestore, onDelete }: Props) {
  const [understood, setUnderstood] = useState(false);
  const run = dialog?.run;
  const close = () => { setUnderstood(false); setDialog(null); };
  const completed = run?.status === "completed";

  return (
    <>
      <Modal open={dialog?.type === "details"} title="Backup details" onClose={close}>
        {run && (
          <>
            <dl className="admin-facts">
              <div><dt>Created</dt><dd>{formatDateTime(run.created_at)}</dd></div>
              <div><dt>Type</dt><dd>{TYPE_LABELS[run.backup_type]}</dd></div>
              <div><dt>Started by</dt><dd>{run.created_by ? names[run.created_by] ?? "Administrator" : "Schedule"}</dd></div>
              <div><dt>Destination</dt><dd>Cloud (private storage){run.downloaded_at ? " · local copy downloaded" : ""}</dd></div>
              <div><dt>Size</dt><dd>{formatSize(run.size_bytes)}</dd></div>
              <div><dt>Format</dt><dd>PostgreSQL dump, AES-256 encrypted</dd></div>
              <div><dt>Records</dt><dd>{run.row_counts ? `${Object.values(run.row_counts).reduce((a, b) => a + b, 0).toLocaleString()} in ${Object.keys(run.row_counts).length} tables` : "—"}</dd></div>
              <div><dt>Integrity</dt><dd>{run.verification_detail ?? "Not verified yet"}{run.verified_at ? ` (${formatDateTime(run.verified_at)})` : ""}</dd></div>
              <div className="admin-facts__wide"><dt>SHA-256 checksum</dt><dd><code>{run.sha256 ?? "—"}</code></dd></div>
              {run.error_message && <div className="admin-facts__wide"><dt>Error</dt><dd>{run.error_message}</dd></div>}
            </dl>
            {completed && (
              <div className="ui-modal__actions">
                <Button variant="outline" disabled={busy} onClick={() => onDownload(run)}>Download</Button>
                <Button variant="outline" disabled={busy || locked} onClick={() => onVerify(run)}>Verify</Button>
                <Button variant="danger" disabled={busy || locked} onClick={() => setDialog({ type: "delete", run })}>Delete</Button>
                <Button disabled={busy || locked} onClick={() => setDialog({ type: "restore", run })}>Restore…</Button>
              </div>
            )}
          </>
        )}
      </Modal>

      <Modal open={dialog?.type === "restore"} title="Restore this backup?" role="alertdialog" preventClose={busy} onClose={close}>
        {run && (
          <>
            <dl className="admin-facts">
              <div><dt>Date</dt><dd>{formatDate(run.created_at)}</dd></div>
              <div><dt>Time</dt><dd>{formatTime(run.created_at)}</dd></div>
              <div><dt>Size</dt><dd>{formatSize(run.size_bytes)}</dd></div>
              <div><dt>Type</dt><dd>{TYPE_LABELS[run.backup_type]}</dd></div>
            </dl>
            <p className="ui-confirm-impact">All records go back to this point. Anything added or changed afterwards will be removed. Activity logs, backup history and current passwords are kept. A safety backup is made first, and if the restore fails nothing is changed.</p>
            <label className="admin-check">
              <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
              <span><strong>I have asked everyone to stop entering data.</strong></span>
            </label>
            <div className="ui-modal__actions">
              <Button variant="outline" onClick={close} disabled={busy}>Go back</Button>
              <Button variant="danger" disabled={!understood} loading={busy} loadingText="Starting…" onClick={() => { setUnderstood(false); onRestore(run); }}>Continue</Button>
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog open={dialog?.type === "delete"} title="Delete this backup?" variant="danger" confirmLabel="Delete" loading={busy}
        message={run ? `The ${TYPE_LABELS[run.backup_type].toLowerCase()} backup from ${formatDateTime(run.created_at)} will be permanently removed from cloud storage.` : ""}
        impactSummary="The three newest backups and any younger than 7 days are protected."
        onCancel={close} onConfirm={() => run && onDelete(run)} />
    </>
  );
}
