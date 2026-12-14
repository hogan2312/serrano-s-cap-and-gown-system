import { useCallback, useEffect, useState } from "react";
import { getUsers, updateUserRole, updateUserProfile, createUserAccount, setUserActiveStatus, changeManagedUserPassword } from "../../lib/userManagement";
import { supabase } from "../../lib/supabase";
import { ROLE_LABELS, type AppRole, type UserProfile } from "../../types/permissions";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Modal } from "../../components/ui/Modal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DataTable } from "../../components/ui/DataTable";
import { Toast } from "../../components/ui/Toast";
import UserForm from "./UserForm";
import UserPermissions from "./UserPermissions";
import ChangeUserPasswordForm from "./ChangeUserPasswordForm";
import RolesPage from "../roles/RolesPage";

type PendingAction =
  | { type: "status"; user: UserProfile }
  | { type: "role"; user: UserProfile; role: AppRole }
  | null;

export default function UsersPage() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<{ id: number; text: string; type: "success" | "danger" } | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [processingUser, setProcessingUser] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [editUser, setEditUser] = useState<UserProfile | null>(null);
  const [permissionsUser, setPermissionsUser] = useState<UserProfile | null>(null);
  const [passwordUser, setPasswordUser] = useState<UserProfile | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const notify = (text: string, type: "success" | "danger" = "success") => {
    setMessage({ id: Date.now() + Math.random(), text, type });
  };
  const dismissMessage = useCallback(() => setMessage(null), []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(await getUsers());
    } catch (error) {
      console.error("GET USERS ERROR:", error);
      notify(`Unable to load users: ${error instanceof Error ? error.message : String(error)}`, "danger");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
    if (supabase) {
      void supabase.auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id ?? null));
    }
  }, [loadUsers]);

  async function handleCreateUser(data: { email: string; username: string; display_name: string; password: string; role: "admin" | "staff" | "finance_staff" }) {
    await createUserAccount(data);
    setShowForm(false);
    notify("User account created successfully.");
    await loadUsers();
  }

  async function confirmPendingAction() {
    if (!pendingAction) return;
    const action = pendingAction;
    setProcessingUser(action.user.id);
    setMessage(null);
    try {
      if (action.type === "role") {
        if (!supabase) throw new Error("Supabase is not configured.");
        const { data, error } = await supabase.auth.getUser();
        if (error || !data.user) throw new Error("Your session has expired. Please sign in again.");
        await updateUserRole(action.user.id, action.role, data.user.id);
        notify(`${action.user.display_name}'s role was updated to ${ROLE_LABELS[action.role]}.`);
      } else {
        if (!supabase) throw new Error("Supabase is not configured.");
        const { data, error } = await supabase.auth.getUser();
        if (error || !data.user) throw new Error("Your session has expired. Please sign in again.");
        if (action.user.id === data.user.id && action.user.is_active) throw new Error("You cannot deactivate your own account.");
        await setUserActiveStatus(action.user.id, !action.user.is_active);
        notify(`User account ${action.user.is_active ? "deactivated" : "activated"} successfully.`);
      }
      setPendingAction(null);
      await loadUsers();
    } catch (error) {
      console.error("USER MANAGEMENT ACTION ERROR:", error);
      notify(error instanceof Error ? error.message : "The requested action failed.", "danger");
      setPendingAction(null);
    } finally {
      setProcessingUser(null);
    }
  }

  async function handleEditUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editUser) return;
    const form = new FormData(event.currentTarget);
    setProcessingUser(editUser.id);
    try {
      await updateUserProfile(editUser.id, {
        username: String(form.get("username") ?? ""),
        display_name: String(form.get("display_name") ?? ""),
      });
      notify("User information updated successfully.");
      setEditUser(null);
      await loadUsers();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to update user information.", "danger");
    } finally {
      setProcessingUser(null);
    }
  }

  async function handleChangePassword(password: string) {
    if (!passwordUser) return;
    setProcessingUser(passwordUser.id);
    setMessage(null);
    try {
      await changeManagedUserPassword(passwordUser.id, password);
      notify(`Password changed successfully for ${passwordUser.display_name}.`);
      setPasswordUser(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to change the user's password.", "danger");
      throw error;
    } finally {
      setProcessingUser(null);
    }
  }

  const filteredUsers = users.filter((user) => `${user.display_name} ${user.username}`.toLowerCase().includes(search.toLowerCase()));
  const pendingIsStatus = pendingAction?.type === "status";

  return (
    <div className="page-container users-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>User Management</h1>
          <p className="muted">Manage user accounts, roles, and access.</p>
        </div>
        <Button onClick={() => setShowForm(true)}>+ Create User</Button>
      </div>

      {message ? <Toast id={message.id} message={message.text} type={message.type} onDismiss={dismissMessage} /> : null}

      <div className="users-toolbar">
        <Input aria-label="Search users" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or username..." />
        <Button variant="outline" onClick={() => void loadUsers()} disabled={loading}>{loading ? "Refreshing..." : "Refresh"}</Button>
      </div>

      <section className="users-role-permissions">
        <div className="page-heading"><div><h2>Roles &amp; Permissions</h2><p className="muted">Configure the default permissions inherited by each role.</p></div></div>
        <RolesPage embedded />
      </section>

      <div className="users-section-divider" role="separator" aria-hidden="true" />
      <section className="users-accounts-section">
        <div className="users-accounts-heading">
          <div><h2>User Accounts</h2><p className="muted">Manage individual accounts, roles, and access.</p></div>
          <span className="users-count">{filteredUsers.length} {filteredUsers.length === 1 ? "user" : "users"}</span>
        </div>
      <DataTable<UserProfile>
        key={search}
        rowKey={(user) => user.id}
        data={filteredUsers}
        loading={loading}
        loadingMessage="Loading users..."
        emptyMessage="No users match your search."
        initialPageSize={10}
        columns={[
          { key: "user", header: "User", render: (user) => <strong>{user.display_name}</strong> },
          { key: "username", header: "Username", render: (user) => user.username },
          {
            key: "role",
            header: "Role",
            render: (user) => (
              <Select aria-label={`Role for ${user.display_name}`} value={user.role ?? "staff"} disabled={user.role === "super_admin" || processingUser === user.id}
                onChange={(event) => setPendingAction({ type: "role", user, role: event.target.value as AppRole })}>
                {user.role === "super_admin" ? <option value="super_admin">{ROLE_LABELS.super_admin}</option> : null}
                <option value="admin">Admin</option><option value="staff">Staff</option><option value="finance_staff">Finance Staff</option>
              </Select>
            ),
          },
          { key: "status", header: "Status", render: (user) => <StatusBadge status={user.is_active ? "active" : "inactive"}>{user.is_active ? "Active" : "Inactive"}</StatusBadge> },
          {
            key: "actions",
            header: "Actions",
            render: (user) => (
              <div className="data-table-actions">
                <Button variant="outline"
                  disabled={processingUser === user.id || user.role === "super_admin" && user.id !== currentUserId || user.id === currentUserId && user.role !== "super_admin"}
                  onClick={() => setEditUser(user)}>{user.id === currentUserId ? "Edit My Profile" : "Edit"}</Button>
                <Button variant="outline" disabled={user.role === "super_admin" || !user.is_active}
                  onClick={() => setPermissionsUser(user)}>Permissions</Button>
                <Button variant="outline" disabled={user.id === currentUserId || processingUser === user.id}
                  onClick={() => setPasswordUser(user)}>Change Password</Button>
                <Button variant={user.is_active ? "danger" : "outline"} disabled={user.role === "super_admin" || processingUser === user.id}
                  onClick={() => setPendingAction({ type: "status", user })}>{processingUser === user.id ? "Processing..." : user.is_active ? "Deactivate" : "Activate"}</Button>
              </div>
            ),
          },
        ]}
      />
      </section>

      <Modal open={Boolean(editUser)} title={`Edit User — ${editUser?.display_name ?? ""}`}
        description="Update the user's profile information. Email and password are managed separately."
        onClose={() => setEditUser(null)} size="md">
        {editUser ? (
          <form className="user-form" onSubmit={(event) => void handleEditUser(event)}>
            <div className="user-form__grid">
              <label className="form-field"><span>Full Name</span><Input name="display_name" defaultValue={editUser.display_name} required /></label>
              <label className="form-field"><span>Username</span><Input name="username" defaultValue={editUser.username} required /></label>
            </div>
            <div className="ui-modal__actions">
              <Button type="button" variant="outline" onClick={() => setEditUser(null)}>Cancel</Button>
              <Button type="submit" disabled={processingUser === editUser.id}>{processingUser === editUser.id ? "Saving..." : "Save Changes"}</Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal open={showForm} title="Create User Account" description="Create a new account and assign its initial role." onClose={() => setShowForm(false)} size="lg" showCloseButton={false} closeOnEscape={false}>
        <UserForm onSubmit={handleCreateUser} onCancel={() => setShowForm(false)} />
      </Modal>

      <Modal
        open={Boolean(permissionsUser)}
        title={`Permissions — ${permissionsUser?.display_name ?? "User"}`}
        description="Choose whether this user inherits each permission from their role, is explicitly allowed, or is explicitly denied."
        onClose={() => setPermissionsUser(null)}
        size="lg"
      >
        {permissionsUser ? <UserPermissions userId={permissionsUser.id} /> : null}
      </Modal>

      <Modal
        open={Boolean(passwordUser)}
        title={`Change Password — ${passwordUser?.display_name ?? "User"}`}
        description="This immediately replaces the user's current password. This action is recorded in Activity Logs."
        onClose={() => setPasswordUser(null)}
        size="md"
      >
        {passwordUser ? <ChangeUserPasswordForm displayName={passwordUser.display_name} onSubmit={handleChangePassword} onCancel={() => setPasswordUser(null)} /> : null}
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
        onConfirm={() => void confirmPendingAction()}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
