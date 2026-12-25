import { NotificationCenter } from "./NotificationCenter";
import { UserProfile } from "./UserProfile";
import emblem from "../../assets/serranos-emblem.webp";
import { useBranding } from "../../hooks/useAppSettings";

type Props = {
  pageLabel: string;
  userId: string;
  email: string;
  onSignOut: () => void;
};

export function AppTopBar({ pageLabel, userId, email, onSignOut }: Props) {
  const { app_name, logo } = useBranding();
  return (
    <header className="app-topbar">
      <div className="app-topbar__brand">
        <img className="app-topbar__logo" src={logo || emblem} alt="" />
      </div>
      <div className="app-topbar__page">
        <span className="app-topbar__eyebrow">{app_name}</span>
        <strong className="app-topbar__current">{pageLabel}</strong>
      </div>
      <div className="app-topbar__right">
        <NotificationCenter />
        <UserProfile userId={userId} email={email} onSignOut={onSignOut} />
      </div>
    </header>
  );
}
