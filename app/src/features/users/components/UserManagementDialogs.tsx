import type { FormEvent } from "react";
import { ROLE_LABELS, type AppRole, type UserProfile } from "../../../types/permissions";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import UserForm from "../UserForm";
import UserPermissions from "../UserPermissions";
import ChangeUserPasswordForm from "../ChangeUserPasswordForm";

export type PendingUserAction =
  | { type: "status"; user: UserProfile }
  | { type: "role"; user: UserProfile; role: AppRole }
  | null;

type CreateUserData = {
  email: string;
  username: string;
  display_name: string;
  password: string;
  role: "admin" | "staff" | "finance_staff";
};

type Props = {
  editUser: UserProfile | null;
  editEmail: string;
  editEmailLoading: boolean;
  showForm: boolean;
  permissionsUser: UserProfile | null;
  passwordUser: UserProfile | null;
  pendingAction: PendingUserAction;
  pendingIsStatus: boolean;
  processingUser: string | null;
  onCloseEdit: () => void;
  onEditEmailChange: (value: string) => void;
  onEditSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCloseCreate: () => void;
  onCreateUser: (data: CreateUserData) => Promise<void>;
  onClosePermissions: () => void;
  onClosePassword: () => void;
  onChangePassword: (password: string) => Promise<void>;
  onConfirmPending: () => void;
  onCancelPending: () => void;
};

export function UserManagementDialogs({
  editUser, editEmail, editEmailLoading, showForm, permissionsUser, passwordUser,
  pendingAction, pendingIsStatus, processingUser, onCloseEdit, onEditEmailChange,
  onEditSubmit, onCloseCreate, onCreateUser, onClosePermissions, onClosePassword,
  onChangePassword, onConfirmPending, onCancelPending,
}: Props) {
  return <>
    <Modal open={Boolean(editUser)} title={`Edit User — ${editUser?.display_name ?? ""}`}
      description="Update the user's name, username, and sign-in email address."
      onClose={onCloseEdit} size="md">
      {editUser ? (
        <form className="user-form" onSubmit={onEditSubmit}>
          <div className="user-form__grid">
            <label className="form-field"><span>Full Name</span><Input name="display_name" defaultValue={editUser.display_name} required /></label>
            <label className="form-field"><span>Username</span><Input name="username" defaultValue={editUser.username} required /></label>
            <label className="form-field"><span>Email Address</span><Input name="email" type="email" value={editEmail} onChange={(event) => onEditEmailChange(event.target.value)} placeholder={editEmailLoading ? "Loading email..." : "Enter email address"} autoComplete="email" disabled={editEmailLoading} required /></label>
          </div>
          <div className="ui-modal__actions">
            <Button type="button" variant="outline" onClick={onCloseEdit}>Cancel</Button>
            <Button type="submit" disabled={processingUser === editUser.id || editEmailLoading}>{processingUser === editUser.id ? "Saving..." : "Save Changes"}</Button>
          </div>
        </form>
      ) : null}
    </Modal>

    <Modal open={showForm} title="Create User Account" description="Create a new account and assign its initial role." onClose={onCloseCreate} size="lg" showCloseButton={false} closeOnEscape={false}>
      <UserForm onSubmit={onCreateUser} onCancel={onCloseCreate} />
    </Modal>

    <Modal open={Boolean(permissionsUser)} title={`Permissions — ${permissionsUser?.display_name ?? "User"}`}
      description="Choose whether this user inherits each permission from their role, is explicitly allowed, or is explicitly denied."
      onClose={onClosePermissions} size="lg">
      {permissionsUser ? <UserPermissions userId={permissionsUser.id} /> : null}
    </Modal>

    <Modal open={Boolean(passwordUser)} title={`Change Password — ${passwordUser?.display_name ?? "User"}`}
      description="This immediately replaces the user's current password. This action is recorded in Activity Logs."
      onClose={onClosePassword} size="md">
      {passwordUser ? <ChangeUserPasswordForm displayName={passwordUser.display_name} onSubmit={onChangePassword} onCancel={onClosePassword} /> : null}
    </Modal>

    <ConfirmDialog
      open={Boolean(pendingAction)}
      title={pendingIsStatus ? `${pendingAction?.type === "status" && pendingAction.user.is_active ? "Deactivate" : "Activate"} user account?` : "Confirm role change?"}
      message={pendingAction ? pendingAction.type === "status"
        ? `Are you sure you want to ${pendingAction.user.is_active ? "deactivate" : "activate"} ${pendingAction.user.display_name}'s account?`
        : `Change ${pendingAction.user.display_name}'s role from ${ROLE_LABELS[pendingAction.user.role ?? "staff"]} to ${ROLE_LABELS[pendingAction.role]}?` : "Confirm this action."}
      confirmLabel={pendingIsStatus ? (pendingAction?.type === "status" && pendingAction.user.is_active ? "Deactivate Account" : "Activate Account") : "Save Role Change"}
      variant={pendingIsStatus && pendingAction?.type === "status" && pendingAction.user.is_active ? "danger" : "primary"}
      loading={Boolean(pendingAction && processingUser === pendingAction.user.id)}
      onConfirm={onConfirmPending}
      onCancel={onCancelPending}
    />
  </>;
}
