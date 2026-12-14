import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";

type CreatableRole = "admin" | "staff" | "finance_staff";
type UserFormData = { email: string; username: string; display_name: string; password: string; role: CreatableRole };
type UserFormProps = { onSubmit: (data: UserFormData) => Promise<void>; onCancel: () => void };

export default function UserForm({ onSubmit, onCancel }: UserFormProps) {
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<CreatableRole>("staff");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmCreate, setConfirmCreate] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const isDirty = Boolean(email || username || displayName || password || role !== "staff");
  const formData: UserFormData = { email: email.trim(), username: username.trim(), display_name: displayName.trim(), password, role };

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 8) { setError("Password must contain at least 8 characters."); return; }
    if (!email.trim() || !username.trim() || !displayName.trim()) { setError("Complete all required fields."); return; }
    setConfirmCreate(true);
  }

  async function confirmSubmit() {
    setSubmitting(true);
    setError("");
    try {
      await onSubmit(formData);
      setConfirmCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create user.");
      setConfirmCreate(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="user-form">
        <div className="user-form__grid">
          <FormField label="Full Name" htmlFor="user-display-name">
            <Input id="user-display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" required />
          </FormField>
          <FormField label="Username" htmlFor="user-username">
            <Input id="user-username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
          </FormField>
          <FormField label="Email Address" htmlFor="user-email">
            <Input id="user-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </FormField>
          <FormField label="Temporary Password" htmlFor="user-password" hint="Use at least 8 characters.">
            <Input id="user-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} autoComplete="new-password" required />
          </FormField>
          <FormField label="Assigned Role" htmlFor="user-role">
            <Select id="user-role" value={role} onChange={(e) => setRole(e.target.value as CreatableRole)}>
              <option value="staff">Staff</option>
              <option value="finance_staff">Finance Staff</option>
              <option value="admin">Admin</option>
            </Select>
          </FormField>
        </div>
        {error ? <div className="ui-alert ui-alert--danger" role="alert">{error}</div> : null}
        <div className="ui-modal__actions">
          <Button type="button" variant="outline" onClick={() => isDirty ? setConfirmCancel(true) : onCancel()} disabled={submitting}>Cancel</Button>
          <Button type="submit" disabled={submitting}>{submitting ? "Creating..." : "Create Account"}</Button>
        </div>
      </form>
      <ConfirmDialog open={confirmCreate} title="Create this user account?" message={`Create an account for ${displayName.trim() || "this user"} with the ${role.replaceAll("_", " ")} role?`} confirmLabel="Create Account" loading={submitting} onConfirm={() => void confirmSubmit()} onCancel={() => setConfirmCreate(false)} />
      <ConfirmDialog open={confirmCancel} title="Discard this form?" message="Your entered information will be lost. Do you want to close the form?" confirmLabel="Discard Changes" variant="danger" onConfirm={() => { setConfirmCancel(false); onCancel(); }} onCancel={() => setConfirmCancel(false)} />
    </>
  );
}
