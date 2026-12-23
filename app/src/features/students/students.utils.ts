// Pure formatting and HTML-safety helpers for student workflows.
import type { SchoolYear } from "./students.types";

export function messageOf(error: unknown) {
  if (error && typeof error === "object" && "message" in error)
    return String((error as { message: unknown }).message);
  return typeof error === "string" ? error : "An unexpected error occurred.";
}
export const graduationLabel = (level: SchoolYear["graduation_level"]) =>
  level === "KINDER"
    ? "Kinder"
    : level === "GRADE_6"
      ? "Grade 6 · Elementary"
      : "Grade 12 · SHS";
export function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ] ?? char,
  );
}
