export type Page =
  | "dashboard" | "schools" | "inventory"
  | "students" | "finance" | "calendar" | "users" | "activity" | "reports";

export const navigation: Array<{ id: Page; label: string; icon: string; group?: string }> = [
  { id: "dashboard", label: "Dashboard", icon: "▦" },
  { id: "schools", label: "Schools", icon: "⌂", group: "Registration" },
  { id: "students", label: "Students", icon: "♙", group: "Registration" },
  { id: "inventory", label: "Inventory", icon: "▤", group: "Operations" },
  { id: "finance", label: "Finance", icon: "₱", group: "Operations" },
  { id: "calendar", label: "Calendar", icon: "□", group: "Operations" },
  { id: "reports", label: "Reports", icon: "▧", group: "Operations" },
  { id: "users", label: "User Management", icon: "♟", group: "Administration" },
  { id: "activity", label: "Activity Logs", icon: "◷", group: "Administration" },
];
