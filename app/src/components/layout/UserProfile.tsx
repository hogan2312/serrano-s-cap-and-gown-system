import { useEffect, useRef, useState } from "react";
import { getSupabaseClient } from "../../lib/supabase";
import { ConfirmDialog } from "../ui/ConfirmDialog";

type Profile = { display_name: string | null; username: string | null };

export function UserProfile({ userId, email, onSignOut, placement = "header" }: { userId: string; email: string; onSignOut: () => void; placement?: "header" | "sidebar" }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const rootRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    let active = true;
    if (!userId) return;
    void getSupabaseClient()
      .from("profiles")
      .select("display_name,username")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => { if (active && data) setProfile(data as Profile); });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) rootRef.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const label = profile?.display_name?.trim() || email || "Account";
  const initials = label.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();

  return (
    <details className={`app-profile-menu${placement === "sidebar" ? " app-profile-menu--sidebar" : ""}`} ref={rootRef}>
      <summary className="app-profile" aria-label={`Account menu for ${label}`}>
        <span className="app-profile__avatar">{initials || "U"}</span>
        <span className="app-profile__text">
          <strong>{label}</strong>
          <small>{profile?.username ? `@${profile.username}` : email}</small>
        </span>
        <svg className="app-profile__chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </summary>
      <div className="app-profile-menu__panel">
        <div className="app-profile-menu__identity"><strong>{label}</strong><span>{email}</span></div>
        <button type="button" onClick={() => { rootRef.current && (rootRef.current.open = false); setConfirmSignOut(true); }}>Sign out</button>
      </div>
      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out of SCAG?"
        message="Are you sure you want to sign out? You will need to sign in again to access SCAG."
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        variant="danger"
        onConfirm={() => { setConfirmSignOut(false); onSignOut(); }}
        onCancel={() => setConfirmSignOut(false)}
      />
    </details>
  );
}
