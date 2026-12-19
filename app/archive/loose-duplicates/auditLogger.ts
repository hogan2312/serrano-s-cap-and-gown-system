import type { ConfirmationTier } from '../components/DestructiveConfirmDialog';

export interface AuditEntry {
  timestamp: string;
  module: 'Inventory' | 'Finance';
  tier: ConfirmationTier;
  action: string;
  targetId: string;
  reason?: string;
}

const STORAGE_KEY = 'ops_ledger_audit_log_v1';

export function recordAuditEntry(entry: Omit<AuditEntry, 'timestamp'>): AuditEntry {
  const fullEntry: AuditEntry = {
    ...entry,
    timestamp: new Date().toISOString(),
  };

  try {
    const existing = readAuditEntries();
    const next = [fullEntry, ...existing].slice(0, 200);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage quota or private mode fallback
  }

  return fullEntry;
}

export function readAuditEntries(): AuditEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
