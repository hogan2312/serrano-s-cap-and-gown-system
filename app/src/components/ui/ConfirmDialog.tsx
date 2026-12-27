import { useEffect, useId, useState } from "react";
import { Button } from "./Button";
import { HoldButton } from "./HoldButton";
import { Input } from "./Input";
import { Modal } from "./Modal";

type Props = {
  open: boolean;
  title: string;
  message: string;
  impactSummary?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "danger";
  tier?: "soft" | "hard";
  requiredPhrase?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({
  open,
  title,
  message,
  impactSummary,
  confirmLabel = "Confirm",
  cancelLabel = "Go back",
  variant = "primary",
  tier = "soft",
  requiredPhrase,
  loading = false,
  onConfirm,
  onCancel,
}: Props) {
  const messageId = useId();
  const phraseId = useId();
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (!open) setTyped("");
  }, [open]);

  const needsPhrase = tier === "hard" && Boolean(requiredPhrase);
  const canConfirm = !needsPhrase || typed.trim() === requiredPhrase;
  // Delete, archive and deactivate need a sustained press; other confirmations stay one tap.
  const holdVerb = variant === "danger" ? /^(delete|archive|deactivate)\b/i.exec(confirmLabel)?.[1].toLowerCase() : undefined;
  const holdBusy = holdVerb === "delete" ? "Deleting…" : holdVerb === "archive" ? "Archiving…" : "Deactivating…";

  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      size="sm"
      role="alertdialog"
      describedBy={messageId}
      preventClose={loading}
      closeOnBackdrop={!loading}
    >
      <p id={messageId} className="ui-confirm-message">{message}</p>
      {impactSummary ? <p className="ui-confirm-impact">{impactSummary}</p> : null}
      {needsPhrase ? (
        <div className="scag-confirm-typed">
          <label htmlFor={phraseId}>Type <strong>{requiredPhrase}</strong> to confirm:</label>
          <Input
            id={phraseId}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={requiredPhrase}
            autoComplete="off"
          />
        </div>
      ) : null}
      <div className="ui-modal__actions">
        <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
          {cancelLabel}
        </Button>
        {holdVerb ? (
          <HoldButton
            key={String(open)}
            label={`Hold to ${confirmLabel.toLowerCase()}`}
            busyLabel={holdBusy}
            onComplete={onConfirm}
            disabled={!canConfirm}
            loading={loading}
          />
        ) : (
          <Button
            type="button"
            variant={variant === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            disabled={!canConfirm}
            loading={loading}
            loadingText="Please wait..."
          >
            {confirmLabel}
          </Button>
        )}
      </div>
    </Modal>
  );
}
