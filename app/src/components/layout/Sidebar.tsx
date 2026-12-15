import { useEffect } from "react";
import type { Page } from "../../types/navigation";
import { navigation } from "../../types/navigation";
import { UserProfile } from "./UserProfile";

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

export function Sidebar({ page, isOnline, email, userId, mobileOpen, onNavigate, onClose, onSignOut }: Props) {
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen, onClose]);

  return (
    <>
      <button className={`sidebar-scrim${mobileOpen ? " is-visible" : ""}`} aria-label="Close navigation" onClick={onClose} tabIndex={mobileOpen ? 0 : -1} />
      <aside id="scag-primary-navigation" className={`app-sidebar${mobileOpen ? " is-open" : ""}`} aria-label="Main navigation">
        <div className="app-sidebar__mobile-tools">
          <button className="sidebar-close" onClick={onClose} aria-label="Close menu">×</button>
        </div>
        <nav className="app-sidebar__nav">
          {navigation.map((item, index) => (
            <div className="app-nav-entry" key={item.id}>
              {item.group && navigation.findIndex((candidate) => candidate.group === item.group) === index && <p className="app-nav-group-label">{item.group}</p>}
              <button className={`app-nav-item${page === item.id ? " is-active" : ""}`} aria-current={page === item.id ? "page" : undefined}
                onClick={() => { onNavigate(item.id); onClose(); }}>
                <span className="app-nav-item__icon" aria-hidden="true">{item.icon}</span><span>{item.label}</span>
              </button>
            </div>
          ))}
        </nav>
        <div className="app-sidebar__footer">
          <span className={`connection-status ${isOnline ? "online" : "offline"}`}>{isOnline ? "● Online" : "● Offline"}</span>
          <UserProfile userId={userId} email={email} onSignOut={onSignOut} placement="sidebar" />
        </div>
      </aside>
    </>
  );
}
