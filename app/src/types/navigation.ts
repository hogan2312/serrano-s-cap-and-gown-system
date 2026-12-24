export type Page =
  | "dashboard" | "schools" | "inventory"
  | "students" | "finance" | "employees" | "salary-setup" | "payroll" | "salary-advances" | "calendar" | "users" | "activity" | "settings" | "backups" | "reports" | "more";

export const navigation: Array<{ id: Page; label: string; icon: string; group?: string }> = [
  { id: "dashboard", label: "Dashboard", icon: "▦" },
  { id: "schools", label: "Schools", icon: "⌂", group: "Registration" },
  { id: "students", label: "Students", icon: "♙", group: "Registration" },
  { id: "inventory", label: "Inventory", icon: "▤", group: "Operations" },
  { id: "calendar", label: "Calendar", icon: "□", group: "Operations" },
  { id: "reports", label: "Reports", icon: "▧", group: "Operations" },
  { id: "finance", label: "Finance", icon: "₱", group: "Finance" },
  { id: "employees", label: "Employees", icon: "♙", group: "Human Resources" },
  { id: "salary-setup", label: "Employee Salary Setup", icon: "＄", group: "Human Resources" },
  { id: "payroll", label: "Payroll Settlements", icon: "₱", group: "Human Resources" },
  { id: "salary-advances", label: "Salary Advances", icon: "↗", group: "Human Resources" },
  { id: "users", label: "User Management", icon: "♟", group: "Administration" },
  { id: "activity", label: "Activity Logs", icon: "◷", group: "Administration" },
  { id: "settings", label: "System Settings", icon: "⚙", group: "Administration" },
  { id: "backups", label: "Backup Management", icon: "⛁", group: "Administration" },
];
