import { NotificationCenter } from "./NotificationCenter";
import { UserProfile } from "./UserProfile";

type Props = {
  pageLabel: string;
  onMenuClick: () => void;
  menuOpen: boolean;
  pushed?: boolean;
  userId: string;
  email: string;
  onSignOut: () => void;
};

export function AppTopBar({ pageLabel, onMenuClick, menuOpen, pushed = false, userId, email, onSignOut }: Props) {
  return (
    <header className={`app-topbar${pushed ? " is-pushed" : ""}`}>
      <button className="mobile-menu-trigger" type="button" onClick={onMenuClick} aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-controls="scag-primary-navigation" aria-expanded={menuOpen}>
        <span /><span /><span />
      </button>
      <div className="app-topbar__page">
        <span className="app-topbar__eyebrow">SERRANO’S CAP &amp; GOWN</span>
        <strong className="app-topbar__current">{pageLabel}</strong>
      </div>
      <div className="app-topbar__right">
        <NotificationCenter />
        <UserProfile userId={userId} email={email} onSignOut={onSignOut} placement="header" />
      </div>
    </header>
  );
}
