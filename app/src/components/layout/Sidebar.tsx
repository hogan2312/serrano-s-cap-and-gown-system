import { useEffect, useMemo, useState } from "react";
import type { Page } from "../../types/navigation";
import { navigation } from "../../types/navigation";
import type { PermissionCode } from "../../types/permissions";
import { usePermissions } from "../../hooks/usePermissions";
import { UserProfile } from "./UserProfile";
import { BrandMark } from "./BrandMark";

type Props = {
  page: Page;
  isOnline: boolean;
  email: string;
  userId: string;
  mobileOpen: boolean;
  onNavigate: (page: Page) => void;
  onClose: () => void;
  onSignOut: () => void;
};

// Keep navigation visibility aligned with the permissions already enforced by
// the application's feature modules and Supabase RLS policies.
function renderSearchMatch(label: string, term: string) {
  if (!term) return label;
  const index = label.toLocaleLowerCase().indexOf(term.toLocaleLowerCase());
  if (index < 0) return label;
  return <>{label.slice(0, index)}<mark className="app-sidebar__search-match">{label.slice(index, index + term.length)}</mark>{label.slice(index + term.length)}</>;
}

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
};

export function Sidebar({ page, isOnline, email, userId, mobileOpen, onNavigate, onClose, onSignOut }: Props) {
  const { hasPermission, loading: permissionsLoading } = usePermissions();
  const [search, setSearch] = useState("");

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
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredGroups = useMemo(() => {
    if (!normalizedSearch) return groups;
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) =>
          `${item.label} ${group.label}`.toLocaleLowerCase().includes(normalizedSearch),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [groups, normalizedSearch]);

  useEffect(() => { setExpandedGroup(activeGroup); }, [activeGroup]);
  useEffect(() => {
    if (normalizedSearch && filteredGroups.length === 1) setExpandedGroup(filteredGroups[0].label);
  }, [normalizedSearch, filteredGroups]);
  useEffect(() => {
    if (!mobileOpen) setSearch("");
  }, [mobileOpen]);
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", onKeyDown); };
  }, [mobileOpen, onClose]);

  return (
    <aside id="scag-primary-navigation" className={`app-sidebar${mobileOpen ? " is-open" : ""}`} aria-label="Main navigation" aria-hidden={!mobileOpen && typeof window !== "undefined" && window.matchMedia("(max-width: 1024px)").matches} aria-modal={mobileOpen || undefined}>
      <div className="app-sidebar__brand-header">
        <BrandMark />
        <button
          type="button"
          className="app-sidebar__close"
          onClick={onClose}
          aria-label="Close navigation sidebar"
          title="Close sidebar"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div className="app-sidebar__mobile-search">
        <label className="app-sidebar__search-box">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search menu..."
            aria-label="Search navigation menu"
            autoComplete="off"
          />
          {search && <button type="button" className="app-sidebar__search-clear" onClick={() => setSearch("")} aria-label="Clear menu search">×</button>}
        </label>
      </div>

      <nav className="app-sidebar__nav" aria-label="Application sections">
        {filteredGroups.map((group) => {
          const expanded = normalizedSearch ? true : expandedGroup === group.label;
          const groupId = `nav-group-${group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
          return <section className={`app-nav-accordion${expanded ? " is-expanded" : ""}`} key={group.label}>
            <button type="button" className={`app-nav-accordion__trigger${group.items.some((item) => item.id === page) ? " has-active" : ""}`} aria-expanded={expanded} aria-controls={groupId} onClick={() => { if (!normalizedSearch) setExpandedGroup(expanded ? "" : group.label); }}>
              <span>{renderSearchMatch(group.label === "Main" ? "Workspace" : group.label, normalizedSearch)}</span><span className="app-nav-accordion__chevron" aria-hidden="true">⌄</span>
            </button>
            <div className="app-nav-accordion__content" id={groupId} hidden={!expanded}>
              {group.items.map((item) => <button key={item.id} className={`app-nav-item${page === item.id ? " is-active" : ""}`} aria-current={page === item.id ? "page" : undefined} onClick={() => { onNavigate(item.id); onClose(); }}>
                <span className="app-nav-item__icon" aria-hidden="true">{item.icon}</span><span>{renderSearchMatch(item.label, normalizedSearch)}</span>
              </button>)}
            </div>
          </section>;
        })}
        {normalizedSearch && filteredGroups.length === 0 && (
          <p className="app-sidebar__search-empty" role="status">No pages found for “{search.trim()}”.</p>
        )}
      </nav>

      <div className="app-sidebar__footer">
        <span className={`connection-status ${isOnline ? "online" : "offline"}`}>{isOnline ? "● Online" : "● Offline"}</span>
        <UserProfile userId={userId} email={email} onSignOut={onSignOut} placement="sidebar" />
      </div>
    </aside>
  );
}
