import { Button } from "./Button";
import { Modal } from "./Modal";

type Props = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "danger";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({ open, title, message, confirmLabel = "Confirm", cancelLabel = "Go back", variant = "primary", loading = false, onConfirm, onCancel }: Props) {
  return (
    <Modal open={open} title={title} onClose={loading ? () => undefined : onCancel} size="sm" role="alertdialog" describedBy="ui-confirm-message">
      <p id="ui-confirm-message" className="ui-confirm-message">{message}</p>
      <div className="ui-modal__actions">
        <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>{cancelLabel}</Button>
        <Button type="button" variant={variant === "danger" ? "danger" : "primary"} onClick={onConfirm} disabled={loading}>
          {loading ? "Please wait..." : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
