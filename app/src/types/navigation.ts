export type Page =
  | "dashboard" | "schools" | "inventory"
  | "students" | "finance" | "employees" | "salary-setup" | "payroll" | "salary-advances" | "calendar" | "users" | "activity" | "settings" | "backups" | "reports" | "more";

export const navigation: Array<{ id: Page; label: string; group?: string }> = [
  { id: "dashboard", label: "Dashboard", },
  { id: "schools", label: "Schools", group: "Registration" },
  { id: "students", label: "Students", group: "Registration" },
  { id: "inventory", label: "Inventory", group: "Operations" },
  { id: "calendar", label: "Calendar", group: "Operations" },
  { id: "reports", label: "Reports", group: "Operations" },
  { id: "finance", label: "Finance", group: "Finance" },
  { id: "employees", label: "Employees", group: "Human Resources" },
  { id: "salary-setup", label: "Employee Salary Setup", group: "Human Resources" },
  { id: "payroll", label: "Payroll Settlements", group: "Human Resources" },
  { id: "salary-advances", label: "Salary Advances", group: "Human Resources" },
  { id: "users", label: "User Management", group: "Administration" },
  { id: "activity", label: "Activity Logs", group: "Administration" },
  { id: "settings", label: "System Settings", group: "Administration" },
  { id: "backups", label: "Backup Management", group: "Administration" },
];
