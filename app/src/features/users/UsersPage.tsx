import { PageSkeleton } from "../../components/ui/PageSkeleton";
import type { DataTableColumn } from "../../components/ui/DataTable";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSupabaseQuery } from "../../hooks/useSupabaseQuery";
import { useNavigate } from "react-router-dom";
import { getUsers, getManagedUserEmail, updateUserRole, updateUserProfile, createUserAccount, setUserActiveStatus, changeManagedUserPassword } from "../../lib/userManagement";
import { supabase } from "../../lib/supabase";
import { ROLE_LABELS, type AppRole, type UserProfile } from "../../types/permissions";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { DataTable } from "../../components/ui/DataTable";
import { useNotifications } from "../../lib/toast";
import { queryKeys } from "../../lib/query/queryKeys";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { UserManageMenu } from "./components/UserManageMenu";
import { UserManagementDialogs, type PendingUserAction } from "./components/UserManagementDialogs";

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
  const [pendingAction, setPendingAction] = useState<PendingUserAction>(null);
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

  if (loading) return <div className="page-container users-page"><PageSkeleton variant="records" label="Loading users" /></div>;

  const userColumns: DataTableColumn<UserProfile>[] = [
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
        ];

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
        columns={userColumns}
        renderMobileRow={(user) => (
          <details className="compact-disclosure">
            <summary>
              <div>
                <strong>{user.display_name}</strong>
                <span>{ROLE_LABELS[user.role ?? "staff"]}</span>
              </div>
              <StatusBadge status={user.is_active ? "active" : "inactive"}>{user.is_active ? "Active" : "Inactive"}</StatusBadge>
            </summary>
            <div className="compact-disclosure__body">
              {userColumns.filter((column) => column.key === "role" || column.key === "actions" || column.key === "username").map((column) => <div key={column.key}><small>{column.header}</small>{column.render(user)}</div>)}
            </div>
          </details>
        )}
      />
      </section>

      <section className="users-role-permissions-link">
        <div><h2>Roles &amp; Permissions</h2><p className="muted">Configure the default access inherited by each role on a dedicated page.</p></div>
        <Button variant="outline" onClick={() => navigate("/role-permissions")}>Manage role permissions <span aria-hidden="true">→</span></Button>
      </section>

      <UserManagementDialogs
        editUser={editUser}
        editEmail={editEmail}
        editEmailLoading={editEmailLoading}
        showForm={showForm}
        permissionsUser={permissionsUser}
        passwordUser={passwordUser}
        pendingAction={pendingAction}
        pendingIsStatus={pendingIsStatus}
        processingUser={processingUser}
        onCloseEdit={() => { setEditUser(null); setEditEmail(""); }}
        onEditEmailChange={setEditEmail}
        onEditSubmit={(event) => void handleEditUser(event)}
        onCloseCreate={() => setShowForm(false)}
        onCreateUser={(data) => handleCreateUser(data)}
        onClosePermissions={() => setPermissionsUser(null)}
        onClosePassword={() => setPasswordUser(null)}
        onChangePassword={handleChangePassword}
        onConfirmPending={() => void confirmPendingAction()}
        onCancelPending={() => setPendingAction(null)}
      />
    </div>
  );
}

