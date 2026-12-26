import { useEffect, useRef, useState } from "react";
import { NotificationCenter } from "./NotificationCenter";
import { UserProfile } from "./UserProfile";
import { DEFAULT_LOGO as emblem } from "../../lib/appConfig";
import { useBranding } from "../../hooks/useAppSettings";
import { DEFAULT_APP_NAME } from "../../lib/appConfig";

type Props = {
  pageLabel: string;
  userId: string;
  email: string;
  onSignOut: () => void;
};

/** True once the page's own heading has scrolled up behind the header. */
function useHeadingHidden(pageLabel: string) {
  const barRef = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const update = () => {
      const heading = [...document.querySelectorAll<HTMLElement>(".workspace-content :is(h1, h2)")]
        .find((element) => element.getClientRects().length > 0);
      const barBottom = barRef.current?.getBoundingClientRect().bottom ?? 0;
      setHidden(Boolean(heading) && heading!.getBoundingClientRect().bottom <= barBottom);
    };
    update();
    // Capture phase also catches scrolling inside nested containers.
    window.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  }, [pageLabel]);

  return { barRef, hidden };
}

export function AppTopBar({ pageLabel, userId, email, onSignOut }: Props) {
  const { app_name, tagline, logo } = useBranding();
  const { barRef, hidden } = useHeadingHidden(pageLabel);
  return (
    <header ref={barRef} className={`app-topbar${hidden ? " is-scrolled" : ""}`}>
      <div className="app-topbar__brand">
        <img className="app-topbar__logo" src={logo || emblem} alt="" />
      </div>
      {/* At the top of a page show the business; once the heading is gone, show the page. */}
      <div className="app-topbar__titles">
        <div className="app-topbar__layer app-topbar__home" aria-hidden={hidden}>
          <strong className="app-topbar__current">{app_name === DEFAULT_APP_NAME ? "Serrano’s" : app_name}</strong>
          <span className="app-topbar__eyebrow">{tagline}</span>
        </div>
        <div className="app-topbar__layer app-topbar__page" aria-hidden={!hidden}>
          <strong className="app-topbar__current">{pageLabel}</strong>
        </div>
      </div>
      <div className="app-topbar__right">
        <NotificationCenter />
        <UserProfile userId={userId} email={email} onSignOut={onSignOut} />
      </div>
    </header>
  );
}
