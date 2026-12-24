import type { ActivityLog } from "../../types/permissions";

export type ActivityChange = {
  key: string;
  label: string;
  from: string;
  to: string;
  kind: "added" | "removed" | "changed";
};

export type ActorNames = Record<string, string>;

const HIDDEN_AUDIT_KEYS = /password|token|secret|credential|hash|salt|otp|private.?key/i;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function readable(value: string) {
  return value.replaceAll("_", " ").replace(/\s+/g, " ").trim().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function shortReference(value: string | null) {
  if (!value) return "—";
  return `#${value.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
}

export function displayValue(value: unknown, actorNames: ActorNames = {}): string {
  if (value === null || value === undefined || value === "") return "Empty";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") {
    if (UUID_PATTERN.test(value)) return actorNames[value] || `Linked record #${value.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
    if (/^(?:\d{4}-\d{2}-\d{2})T/.test(value)) {
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) return date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
    }
    return value;
  }
  if (typeof value === "object") {
    try { return JSON.stringify(value); } catch { return "Updated value"; }
  }
  return String(value);
}

export function getChanges(log: ActivityLog, actorNames: ActorNames = {}): ActivityChange[] {
  const before = log.before_data ?? {};
  const after = log.after_data ?? {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !HIDDEN_AUDIT_KEYS.test(key))
    .sort();

  if (log.action === "insert") {
    return keys.filter((key) => key in after).map((key) => ({ key, label: readable(key), from: "Not set", to: displayValue(after[key], actorNames), kind: "added" as const }));
  }
  if (log.action === "delete") {
    return keys.filter((key) => key in before).map((key) => ({ key, label: readable(key), from: displayValue(before[key], actorNames), to: "Removed", kind: "removed" as const }));
  }
  return keys.filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => ({ key, label: readable(key), from: displayValue(before[key]), to: displayValue(after[key], actorNames), kind: "changed" as const }));
}

export function activitySummary(log: ActivityLog, actorNames: ActorNames = {}) {
  const changes = getChanges(log, actorNames);
  if (changes.length) return changes.slice(0, 2).map((change) => `${change.label}: ${change.from} → ${change.to}`).join(" · ");
  if (log.action === "insert") return "New record created";
  if (log.action === "delete") return "Record deleted";
  if (log.action === "archive") return "Record archived";
  if (log.action === "restore") return "Record restored";
  return "Action recorded; no field-level details were stored.";
}
