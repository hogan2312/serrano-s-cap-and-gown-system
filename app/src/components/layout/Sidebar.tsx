import { useEffect, useMemo, useState } from "react";
import type { Page } from "../../types/navigation";
import { navigation } from "../../types/navigation";
import type { PermissionCode } from "../../types/permissions";
import { usePermissions } from "../../hooks/usePermissions";
import { BrandMark } from "./BrandMark";
import { AppIcon, type AppIconName } from "../ui/AppIcon";

type Props = {
  page: Page;
  isOnline: boolean;
  onNavigate: (page: Page) => void;
};

// Keep navigation visibility aligned with the permissions already enforced by
// the application's feature modules and Supabase RLS policies.
const pagePermission: Partial<Record<Page, PermissionCode>> = {
  schools: "operations.read",
  students: "operations.read",
  inventory: "operations.read",
  calendar: "calendar.manage",
  reports: "reports.read",
  finance: "finance.read",
  employees: "finance.read",
  "salary-setup": "finance.read",
  payroll: "finance.read",
  "salary-advances": "finance.read",
  users: "system.manage_users",
  activity: "audit.read",
  settings: "system.manage_configuration",
  backups: "recovery.manage",
};

export function Sidebar({ page, isOnline, onNavigate }: Props) {
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  const visibleNavigation = useMemo(() => {
    if (permissionsLoading) return navigation.filter((item) => item.id === "dashboard");
    return navigation.filter((item) => {
      if (item.id === "dashboard") return true;
      const required = pagePermission[item.id];
      return !required || hasPermission(required);
    });
  }, [hasPermission, permissionsLoading]);

  const groups = useMemo(() => {
    const result: Array<{ label: string; items: typeof navigation }> = [];
    visibleNavigation.forEach((item) => {
      const label = item.group || "Main";
      let group = result.find((entry) => entry.label === label);
      if (!group) { group = { label, items: [] }; result.push(group); }
      group.items.push(item);
    });
    return result;
  }, [visibleNavigation]);

  const activeGroup = groups.find((group) => group.items.some((item) => item.id === page))?.label ?? "Main";
  const [expandedGroup, setExpandedGroup] = useState(activeGroup);
  useEffect(() => { setExpandedGroup(activeGroup); }, [activeGroup]);

  return (
    <aside className="app-sidebar" aria-label="Main navigation">
      <div className="app-sidebar__brand-header">
        <BrandMark />
      </div>

      <nav className="app-sidebar__nav" aria-label="Application sections">
        {groups.map((group) => {
          const expanded = expandedGroup === group.label;
          const groupId = `nav-group-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
          return <section className={`app-nav-accordion${expanded ? " is-expanded" : ""}`} key={group.label}>
            <button type="button" className={`app-nav-accordion__trigger${group.items.some((item) => item.id === page) ? " has-active" : ""}`} aria-expanded={expanded} aria-controls={groupId} onClick={() => setExpandedGroup(expanded ? "" : group.label)}>
              <span>{group.label === "Main" ? "Workspace" : group.label}</span><span className="app-nav-accordion__chevron" aria-hidden="true">⌄</span>
            </button>
            <div className="app-nav-accordion__content" id={groupId} hidden={!expanded}>
              {group.items.map((item) => <button key={item.id} className={`app-nav-item${page === item.id ? " is-active" : ""}`} aria-current={page === item.id ? "page" : undefined} onClick={() => onNavigate(item.id)}>
                <span className="app-nav-item__icon" aria-hidden="true"><AppIcon name={item.id as AppIconName} /></span><span>{item.label}</span>
              </button>)}
            </div>
          </section>;
        })}
      </nav>

      <div className="app-sidebar__footer">
        <span className={`connection-status ${isOnline ? "online" : "offline"}`}>{isOnline ? "● Online" : "● Offline"}</span>
      </div>
    </aside>
  );
}
