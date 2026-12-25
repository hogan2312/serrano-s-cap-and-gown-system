import type { Page } from "../../types/navigation";
import type { PermissionCode } from "../../types/permissions";

interface MobileMoreMenuProps {
  onNavigate: (page: Page) => void;
  hasPermission: (permission: PermissionCode) => boolean;
  isAdmin: boolean;
  userDisplayName?: string;
  userRoleLabel?: string;
}

export function MobileMoreMenu({
  onNavigate,
  hasPermission,
  isAdmin,
  userDisplayName,
  userRoleLabel,
}: MobileMoreMenuProps) {
  const canReadOperations = hasPermission("operations.read") || isAdmin;
  const canReadReports = hasPermission("reports.read") || isAdmin;
  const canManageUsers = hasPermission("system.manage_users") || isAdmin;
  const canReadAudit = hasPermission("audit.read") || isAdmin;
  const canManageConfig = hasPermission("system.manage_configuration");
  const canManageRecovery = hasPermission("recovery.manage");

  const hasAnyAdminItem =
    isAdmin ||
    canManageUsers ||
    canReadAudit ||
    canManageConfig ||
    canManageRecovery;

  return (
      <section className="scag-mobile-more-page scag-component-pop-in" aria-label="More navigation">
        <div className="scag-mobile-more-page__intro scag-pop-item" style={{ "--pop-index": 0 } as React.CSSProperties}>
          <span className="scag-mobile-more-page__eyebrow">SCAG WORKSPACE</span>
          <h2>More</h2>
          <p>Tools and administration.</p>
          {(userDisplayName || userRoleLabel) && <small>{[userDisplayName, userRoleLabel].filter(Boolean).join(" · ")}</small>}
        </div>
          {canReadOperations && (
            <section className="scag-mobile-more-group scag-pop-item" aria-label="Operations" style={{ "--pop-index": 1 } as React.CSSProperties}>
              <div className="scag-mobile-more-group__title">
                OPERATIONS
              </div>
              <MenuRow
                label="Inventory"
                subtitle="Stock overview, movements & requests"
                onClick={() => onNavigate("inventory")}
              />
              {canReadReports && (
                <MenuRow
                  label="Reports"
                  subtitle="Summaries & exports"
                  onClick={() => onNavigate("reports")}
                />
              )}
            </section>
          )}

          {hasAnyAdminItem && (
            <section className="scag-mobile-more-group scag-pop-item" aria-label="Administration" style={{ "--pop-index": 2 } as React.CSSProperties}>
              <div className="scag-mobile-more-group__title">
                ADMINISTRATION
              </div>
              {isAdmin && (
                <>
                  <MenuRow
                    label="Human Resources"
                    subtitle="Employees, salary setup, payroll & advances"
                    onClick={() => onNavigate("employees")}
                  />
                  <MenuRow
                    label="Payroll Settlements"
                    subtitle="Review & settle payroll periods"
                    onClick={() => onNavigate("payroll")}
                  />
                </>
              )}
              {canManageUsers && (
                <MenuRow
                  label="User Management"
                  subtitle="Accounts, roles & overrides"
                  onClick={() => onNavigate("users")}
                />
              )}
              {canReadAudit && (
                <MenuRow
                  label="Activity Logs"
                  subtitle="Audit trail & history"
                  onClick={() => onNavigate("activity")}
                />
              )}
              {canManageConfig && (
                <MenuRow
                  label="System Settings"
                  subtitle="Branding, business options & security"
                  onClick={() => onNavigate("settings")}
                />
              )}
              {canManageRecovery && (
                <MenuRow
                  label="Backup Management"
                  subtitle="Backups, verification & restore"
                  onClick={() => onNavigate("backups")}
                />
              )}
            </section>
          )}

      </section>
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