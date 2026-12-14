import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { Input } from "../../components/ui/Input";

type Props = {
  displayName: string;
  onSubmit: (password: string) => Promise<void>;
  onCancel: () => void;
};

export default function ChangeUserPasswordForm({ displayName, onSubmit, onCancel }: Props) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 8) { setError("Password must contain at least 8 characters."); return; }
    if (password !== confirmPassword) { setError("The passwords do not match."); return; }

    setSubmitting(true);
    try {
      await onSubmit(password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to change the password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="user-form" onSubmit={(event) => void handleSubmit(event)}>
      <p className="muted">Set a new password for <strong>{displayName}</strong>. The user will need this password the next time they sign in.</p>
      <FormField label="New Password" htmlFor="managed-user-new-password" hint="Use at least 8 characters.">
        <Input id="managed-user-new-password" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} autoComplete="new-password" required />
      </FormField>
      <FormField label="Confirm New Password" htmlFor="managed-user-confirm-password">
        <Input id="managed-user-confirm-password" type={showPassword ? "text" : "password"} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={8} autoComplete="new-password" required />
      </FormField>
      <label className="password-visibility-toggle">
        <input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} />
        Show password
      </label>
      {error ? <div className="ui-alert ui-alert--danger" role="alert">{error}</div> : null}
      <div className="ui-modal__actions">
        <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>Cancel</Button>
        <Button type="submit" disabled={submitting}>{submitting ? "Changing..." : "Change Password"}</Button>
      </div>
    </form>
  );
}
