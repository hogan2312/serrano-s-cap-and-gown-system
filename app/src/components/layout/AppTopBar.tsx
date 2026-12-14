import { BrandMark } from "./BrandMark";
import { NotificationCenter } from "./NotificationCenter";
import { UserProfile } from "./UserProfile";

type Props = {
  pageLabel: string;
  email: string;
  userId: string;
  onMenuClick: () => void;
  menuOpen: boolean;
  onSignOut: () => void;
};

export function AppTopBar({ pageLabel, email, userId, onMenuClick, menuOpen, onSignOut }: Props) {
  return (
    <header className="app-topbar">
      <button className="mobile-menu-trigger" type="button" onClick={onMenuClick} aria-label="Open navigation" aria-controls="scag-primary-navigation" aria-expanded={menuOpen}>
        <span /><span /><span />
      </button>
      <BrandMark />
      <div className="app-topbar__page">
        <span className="app-topbar__eyebrow">SERRANO’S CAP &amp; GOWN</span>
        <strong className="app-topbar__current">{pageLabel}</strong>
      </div>
      <div className="app-topbar__right">
        <NotificationCenter />
        <UserProfile userId={userId} email={email} onSignOut={onSignOut} />
      </div>
    </header>
  );
}
