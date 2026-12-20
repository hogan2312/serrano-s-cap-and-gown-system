import { useState } from "react";
import type { Page } from "../../types/navigation";
import type { PermissionCode } from "../../types/permissions";
import { useNotifications } from "../ui/ToastProvider";

interface MobileMoreMenuProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: Page) => void;
  hasPermission: (permission: PermissionCode) => boolean;
  isAdmin: boolean;
  userDisplayName?: string;
  userRoleLabel?: string;
}

export function MobileMoreMenu({
  open,
  onClose,
  onNavigate,
  hasPermission,
  isAdmin,
  userDisplayName,
  userRoleLabel,
}: MobileMoreMenuProps) {
  const { notify } = useNotifications();

  if (!open) return null;

  const canReadOperations = hasPermission("operations.read") || isAdmin;
  const canReadReports = hasPermission("reports.read") || isAdmin;
  const canManageUsers = hasPermission("system.manage_users") || isAdmin;
  const canReadAudit = hasPermission("audit.read") || isAdmin;
  const canManageConfig = hasPermission("system.manage_configuration") || isAdmin;
  const canManageRecovery = hasPermission("recovery.manage") || isAdmin;

  const hasAnyAdminItem =
    isAdmin ||
    canManageUsers ||
    canReadAudit ||
    canManageConfig ||
    canManageRecovery;

  const go = (page: Page, toastLabel?: string) => {
    onClose();
    onNavigate(page);
    if (toastLabel) {
      notify(toastLabel, { type: "success" });
    }
  };



  return (
    <>
      <section className="scag-mobile-more-page scag-component-pop-in" aria-label="More navigation">
        <div className="scag-mobile-more-page__intro scag-pop-item" style={{ "--pop-index": 0 } as React.CSSProperties}>
          <span className="scag-mobile-more-page__eyebrow">SCAG WORKSPACE</span>
          <h2>More</h2>
          <p>Tools and administration.</p>
          {(userDisplayName || userRoleLabel) && <small>{[userDisplayName, userRoleLabel].filter(Boolean).join(" · ")}</small>}
        </div>
          {canReadOperations && (
            <section className="scag-mobile-more-group scag-pop-item" aria-label="Operations" style={{ "--pop-index": 1 } as React.CSSProperties}>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, opacity: 0.7, marginBottom: "6px" }}>
                OPERATIONS
              </div>
              <MenuRow
                label="Inventory"
                subtitle="Stock overview, movements & requests"
                onClick={() => go("inventory")}
              />
              {canReadReports && (
                <MenuRow
                  label="Reports"
                  subtitle="Summaries & exports"
                  onClick={() => go("reports")}
                />
              )}
            </section>
          )}

          {hasAnyAdminItem && (
            <section className="scag-mobile-more-group scag-pop-item" aria-label="Administration" style={{ "--pop-index": 2 } as React.CSSProperties}>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, opacity: 0.7, marginBottom: "6px" }}>
                ADMINISTRATION
              </div>
              {isAdmin && (
                <>
                  <MenuRow
                    label="Human Resources"
                    subtitle="Employees, salary setup, payroll & advances"
                    onClick={() => go("employees")}
                  />
                  <MenuRow
                    label="Payroll Settlements"
                    subtitle="Review & settle payroll periods"
                    onClick={() => go("payroll")}
                  />
                </>
              )}
              {canManageUsers && (
                <MenuRow
                  label="User Management"
                  subtitle="Accounts, roles & overrides"
                  onClick={() => go("users")}
                />
              )}
              {canReadAudit && (
                <MenuRow
                  label="Activity Logs"
                  subtitle="Audit trail & history"
                  onClick={() => go("activity")}
                />
              )}
              {canManageConfig && (
                <MenuRow
                  label="System Settings"
                  subtitle="Configuration (Phase 6)"
                  onClick={() => {
                    onClose();
                    notify("System Settings screen is scheduled for Phase 6.", { type: "info" });
                  }}
                />
              )}
              {canManageRecovery && (
                <MenuRow
                  label="Backup Management"
                  subtitle="Recovery & backups (Phase 6)"
                  onClick={() => {
                    onClose();
                    notify("Backup Management screen is scheduled for Phase 6.", { type: "info" });
                  }}
                />
              )}
            </section>
          )}

      </section>

    </>
  );
}

function MenuRow({
  label,
  subtitle,
  onClick,
}: {
  label: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="scag-mobile-more-row scag-pop-item" style={{ "--pop-index": 4 } as React.CSSProperties}
    >
      <div>
        <div className="scag-mobile-more-row__title">{label}</div>
        <div className="scag-mobile-more-row__subtitle">{subtitle}</div>
      </div>
      <span aria-hidden="true">›</span>
    </button>
  );
}