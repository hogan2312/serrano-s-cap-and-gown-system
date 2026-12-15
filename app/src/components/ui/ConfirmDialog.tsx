import { useId } from "react";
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
  const messageId = useId();
  return (
    <Modal open={open} title={title} onClose={onCancel} size="sm" role="alertdialog" describedBy={messageId} preventClose={loading} closeOnBackdrop={!loading}>
      <p id={messageId} className="ui-confirm-message">{message}</p>
      <div className="ui-modal__actions">
        <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>{cancelLabel}</Button>
        <Button type="button" variant={variant === "danger" ? "danger" : "primary"} onClick={onConfirm} loading={loading} loadingText="Please wait...">{confirmLabel}</Button>
      </div>
    </Modal>
  );
}
