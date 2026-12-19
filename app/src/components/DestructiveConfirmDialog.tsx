import { useEffect, useId, useRef, useState } from 'react';

export type ConfirmationTier = 'soft' | 'hard';

export interface DestructiveConfirmDialogProps {
  open: boolean;
  tier: ConfirmationTier;
  module: 'Inventory' | 'Finance';
  title: string;
  description: string;
  challengeValue?: string;
  requireReason?: boolean;
  confirmLabel?: string;
  onConfirm: (reason?: string) => Promise<void> | void;
  onCancel: () => void;
}

export function DestructiveConfirmDialog({
  open,
  tier,
  module,
  title,
  description,
  challengeValue = '',
  requireReason = tier === 'hard',
  confirmLabel = 'Confirm Delete',
  onConfirm,
  onCancel,
}: DestructiveConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setTyped('');
      setReason('');
      setError(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const challengeMatched =
    tier === 'soft' ||
    (challengeValue.trim().length > 0 &&
      typed.trim() === challengeValue.trim());

  const reasonValid = !requireReason || reason.trim().length >= 3;
  const canSubmit = challengeMatched && reasonValid && !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(requireReason ? reason.trim() : undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault();
        if (!submitting) onCancel();
      }}
      className="confirm-dialog"
    >
      <form onSubmit={handleSubmit}>
        <p className="confirm-dialog__badge">
          {module} · {tier === 'hard' ? 'High Risk' : 'Confirm'}
        </p>
        <h2 id={titleId}>{title}</h2>
        <p id={descId}>{description}</p>

        {tier === 'hard' && (
          <label className="confirm-dialog__field">
            <span>
              Type <strong>{challengeValue}</strong> to confirm:
            </span>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              required
            />
          </label>
        )}

        {requireReason && (
          <label className="confirm-dialog__field">
            <span>Audit reason:</span>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Briefly explain why this record is being modified..."
              required
            />
          </label>
        )}

        {error && (
          <p role="alert" className="confirm-dialog__error">
            {error}
          </p>
        )}

        <div className="confirm-dialog__actions">
          <button type="button" onClick={onCancel} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" disabled={!canSubmit} data-danger="true">
            {submitting ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
