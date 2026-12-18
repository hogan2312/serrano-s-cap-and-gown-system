import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSupabaseQuery } from "../../hooks/useSupabaseQuery";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { getUsers, getManagedUserEmail, updateUserRole, updateUserProfile, createUserAccount, setUserActiveStatus, changeManagedUserPassword } from "../../lib/userManagement";
import { supabase } from "../../lib/supabase";
import { ROLE_LABELS, type AppRole, type UserProfile } from "../../types/permissions";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Modal } from "../../components/ui/Modal";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DataTable } from "../../components/ui/DataTable";
import { useNotifications } from "../../components/ui/ToastProvider";
import UserForm from "./UserForm";
import UserPermissions from "./UserPermissions";
import ChangeUserPasswordForm from "./ChangeUserPasswordForm";
import { queryKeys } from "../../lib/query/queryKeys";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";

type PendingAction =
  | { type: "status"; user: UserProfile }
  | { type: "role"; user: UserProfile; role: AppRole }
  | null;

export default function UsersPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const usersQuery = useSupabaseQuery<UserProfile[]>(queryKeys.users.directory, getUsers);
  const users = usersQuery.data ?? [];
  const loading = usersQuery.isPending;
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [showForm, setShowForm] = useState(false);
  const [processingUser, setProcessingUser] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [editUser, setEditUser] = useState<UserProfile | null>(null);
  const [editEmail, setEditEmail] = useState("");
  const [editEmailLoading, setEditEmailLoading] = useState(false);
  const [permissionsUser, setPermissionsUser] = useState<UserProfile | null>(null);
  const [passwordUser, setPasswordUser] = useState<UserProfile | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const { notify } = useNotifications();

  const refreshUsers = () => usersQuery.refetch();

  useEffect(() => {
    if (!usersQuery.isError) return;
    console.error("GET USERS ERROR:", usersQuery.error);
    notify(`Unable to load users: ${usersQuery.error instanceof Error ? usersQuery.error.message : String(usersQuery.error)}`, { type: "danger" });
  }, [usersQuery.isError, usersQuery.error, notify]);

  useEffect(() => {
    if (supabase) {
      void supabase.auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id ?? null));
    }
  }, []);

  async function handleCreateUser(data: { email: string; username: string; display_name: string; password: string; role: "admin" | "staff" | "finance_staff" }) {
    await createUserAccount(data);
    setShowForm(false);
    notify("User account created successfully.");
    await queryClient.invalidateQueries({ queryKey: queryKeys.users.directory });
  }

  async function confirmPendingAction() {
    if (!pendingAction) return;
    const action = pendingAction;
    setProcessingUser(action.user.id);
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
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.directory });
    } catch (error) {
      console.error("USER MANAGEMENT ACTION ERROR:", error);
      notify(error instanceof Error ? error.message : "The requested action failed.", { type: "danger" });
      setPendingAction(null);
    } finally {
      setProcessingUser(null);
    }
  }

  async function openEditUser(user: UserProfile) {
    setEditUser(user);
    setEditEmail("");
    setEditEmailLoading(true);
    try {
      setEditEmail(await getManagedUserEmail(user.id));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to load account email.", { type: "danger" });
    } finally {
      setEditEmailLoading(false);
    }
  }

  async function handleEditUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editUser) return;
    const form = new FormData(event.currentTarget);
    setProcessingUser(editUser.id);
    try {
      await updateUserProfile(editUser.id, {
        email: String(form.get("email") ?? ""),
        username: String(form.get("username") ?? ""),
        display_name: String(form.get("display_name") ?? ""),
      });
      notify("User information updated successfully.");
      setEditUser(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.directory });
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to update user information.", { type: "danger" });
    } finally {
      setProcessingUser(null);
    }
  }

  async function handleChangePassword(password: string) {
    if (!passwordUser) return;
    setProcessingUser(passwordUser.id);
    try {
      await changeManagedUserPassword(passwordUser.id, password);
      notify(`Password changed successfully for ${passwordUser.display_name}.`);
      setPasswordUser(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Unable to change the user's password.", { type: "danger" });
      throw error;
    } finally {
      setProcessingUser(null);
    }
  }

  const normalizedUserSearch = debouncedSearch.trim().toLocaleLowerCase();
  const filteredUsers = useMemo(
    () => users.filter((user) =>
      `${user.display_name} ${user.username}`.toLocaleLowerCase().includes(normalizedUserSearch),
    ),
    [users, normalizedUserSearch],
  );
  const pendingIsStatus = pendingAction?.type === "status";

  return (
    <div className="page-container users-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Administration</p>
          <h1>User Management</h1>
          <p className="muted">Manage user accounts, roles, and access.</p>
        </div>
      </div>

      <div className="users-toolbar">
        <Input aria-label="Search users" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name or username..." />
        <Button variant="outline" onClick={() => void refreshUsers()} disabled={loading}>{loading ? "Refreshing..." : "Refresh"}</Button>
      </div>

      <section className="users-accounts-section">
        <div className="users-accounts-heading">
          <div><h2>User Accounts</h2><p className="muted">Manage individual accounts, roles, and access.</p></div>
          <div className="users-accounts-heading__actions"><span className="users-count">{filteredUsers.length} {filteredUsers.length === 1 ? "user" : "users"}</span><Button onClick={() => setShowForm(true)}>+ Create User</Button></div>
        </div>
      <DataTable<UserProfile>
        key={debouncedSearch}
        rowKey={(user) => user.id}
        data={filteredUsers}
        loading={loading}
        loadingMessage="Loading users..."
        emptyMessage="No users match your search."
        initialPageSize={10}
        mobileSummaryKeys={["user", "role", "status", "actions"]}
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
              <div className="user-row-actions">
                <UserManageMenu
                  label={`Manage ${user.display_name}`}
                  onEdit={() => void openEditUser(user)}
                  onPermissions={() => setPermissionsUser(user)}
                  onPassword={() => setPasswordUser(user)}
                  editDisabled={processingUser === user.id || (user.role === "super_admin" && user.id !== currentUserId) || (user.id === currentUserId && user.role !== "super_admin")}
                  permissionsDisabled={user.role === "super_admin" || !user.is_active}
                  passwordDisabled={user.id === currentUserId || processingUser === user.id}
                />
                <Button variant={user.is_active ? "danger" : "outline"} disabled={user.role === "super_admin" || processingUser === user.id} onClick={() => setPendingAction({ type: "status", user })}>{processingUser === user.id ? "Processing..." : user.is_active ? "Deactivate" : "Activate"}</Button>
              </div>
            ),
          },
        ]}
      />
      </section>

      <section className="users-role-permissions-link">
        <div><h2>Roles &amp; Permissions</h2><p className="muted">Configure the default access inherited by each role on a dedicated page.</p></div>
        <Button variant="outline" onClick={() => navigate("/role-permissions")}>Manage role permissions <span aria-hidden="true">→</span></Button>
      </section>

      <Modal open={Boolean(editUser)} title={`Edit User — ${editUser?.display_name ?? ""}`}
        description="Update the user's name, username, and sign-in email address."
        onClose={() => { setEditUser(null); setEditEmail(""); }} size="md">
        {editUser ? (
          <form className="user-form" onSubmit={(event) => void handleEditUser(event)}>
            <div className="user-form__grid">
              <label className="form-field"><span>Full Name</span><Input name="display_name" defaultValue={editUser.display_name} required /></label>
              <label className="form-field"><span>Username</span><Input name="username" defaultValue={editUser.username} required /></label>
              <label className="form-field"><span>Email Address</span><Input name="email" type="email" value={editEmail} onChange={(event) => setEditEmail(event.target.value)} placeholder={editEmailLoading ? "Loading email..." : "Enter email address"} autoComplete="email" disabled={editEmailLoading} required /></label>
            </div>
            <div className="ui-modal__actions">
              <Button type="button" variant="outline" onClick={() => { setEditUser(null); setEditEmail(""); }}>Cancel</Button>
              <Button type="submit" disabled={processingUser === editUser.id || editEmailLoading}>{processingUser === editUser.id ? "Saving..." : "Save Changes"}</Button>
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


function UserManageMenu({ label, onEdit, onPermissions, onPassword, editDisabled, permissionsDisabled, passwordDisabled }: {
  label: string; onEdit: () => void; onPermissions: () => void; onPassword: () => void;
  editDisabled: boolean; permissionsDisabled: boolean; passwordDisabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest(".user-actions-portal") && !target.closest(".user-actions-trigger")) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", onKey); };
  }, [open]);
  function toggle() {
    const button = triggerRef.current;
    if (open) { setOpen(false); return; }
    if (button) {
      const rect = button.getBoundingClientRect();
      const width = 190;
      setPosition({ top: Math.min(rect.bottom + 6, window.innerHeight - 160), left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)) });
    }
    setOpen(true);
  }
  const choose = (action: () => void) => { setOpen(false); action(); };
  return <>
    <button ref={triggerRef} type="button" className="user-actions-trigger" aria-label={label} aria-expanded={open} onClick={toggle}>Manage <span aria-hidden="true">⌄</span></button>
    {open && position ? createPortal(<div className="user-actions-portal" role="menu" style={{ position: "fixed", top: position.top, left: position.left }}>
      <button role="menuitem" type="button" disabled={editDisabled} onClick={() => choose(onEdit)}>Edit profile</button>
      <button role="menuitem" type="button" disabled={permissionsDisabled} onClick={() => choose(onPermissions)}>User permissions</button>
      <button role="menuitem" type="button" disabled={passwordDisabled} onClick={() => choose(onPassword)}>Change password</button>
    </div>, document.body) : null}
  </>;
}
