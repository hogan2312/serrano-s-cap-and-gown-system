import type { PermissionCode } from "../../../types/permissions";

export type ReportKind = "inventory" | "rentals" | "students" | "finance" | "events" | "activity";
export type ReportRow = Record<string, string | number | boolean | null>;

export const reportOptions: Array<{ value: ReportKind; label: string; description: string }> = [
  { value: "inventory", label: "Inventory balance", description: "Available, rented, awaiting inspection, repair, and damaged quantities." },
  { value: "rentals", label: "Rental distribution & returns", description: "School rental records, distributed sets, returns, and outstanding sets." },
  { value: "students", label: "School & student listing", description: "Registered school-year records and active student counts." },
  { value: "finance", label: "Financial summary", description: "Rental charges, recorded payments, expenses, and balances." },
  { value: "events", label: "Calendar schedule", description: "Graduation and related activities within the selected date range." },
  { value: "activity", label: "Activity audit", description: "Recent recorded actions for operational traceability." },
];

export const csvCell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
export const dateOnly = (value: string) => value.slice(0, 10);

export function requiredReportPermission(kind: ReportKind): PermissionCode {
  return kind === "finance" ? "finance.read" : kind === "activity" ? "audit.read" : "operations.read";
}
