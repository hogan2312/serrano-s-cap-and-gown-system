
export type AppRole =
  | "super_admin"
  | "admin"
  | "staff"
  | "finance_staff";

export type PermissionCode =
  | "system.manage_users"
  | "system.manage_configuration"
  | "recovery.manage"
  | "audit.read"
  | "operations.read"
  | "operations.manage"
  | "finance.read"
  | "finance.manage"
  | "reports.read"
  | "calendar.manage";

export interface UserProfile {
  id: string;
  username: string;
  display_name: string;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
  role?: AppRole;
  email?: string;
}

export interface UserPermissionOverride {
  id: string;
  user_id: string;
  permission_code: PermissionCode;
  is_granted: boolean;
  set_by: string;
  created_at: string;
}

export interface ActivityLog {
  id: string | number;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  occurred_at: string;
}

export const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  staff: "Staff",
  finance_staff: "Finance Staff",
};

export const PERMISSIONS: {
  code: PermissionCode;
  label: string;
  description: string;
}[] = [
  {
    code: "system.manage_users",
    label: "Manage Users",
    description: "Create and manage user accounts and roles.",
  },
  {
    code: "system.manage_configuration",
    label: "Manage Configuration",
    description: "Manage system-wide settings.",
  },
  {
    code: "recovery.manage",
    label: "Manage Recovery",
    description: "Perform authorized recovery operations.",
  },
  {
    code: "audit.read",
    label: "View Activity Logs",
    description: "View recorded system activities.",
  },
  {
    code: "operations.read",
    label: "View Operations",
    description: "View operational records.",
  },
  {
    code: "operations.manage",
    label: "Manage Operations",
    description: "Create and update operational records.",
  },
  {
    code: "finance.read",
    label: "View Finance",
    description: "View financial records.",
  },
  {
    code: "finance.manage",
    label: "Manage Finance",
    description: "Create and update financial records.",
  },
  {
    code: "reports.read",
    label: "View Reports",
    description: "Access system reports.",
  },
  {
    code: "calendar.manage",
    label: "Manage Calendar",
    description: "Create and update calendar events.",
  },
];
