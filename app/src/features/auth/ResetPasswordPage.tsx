import { DEFAULT_LOGO as emblem } from "../../lib/appConfig";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import "../../styles/auth-clay.css";

type Props = { onComplete: () => void; };

export default function ResetPasswordPage({ onComplete }: Props) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [validSession, setValidSession] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    async function verifyRecoverySession() {
      if (!supabase) {
        if (active) { setMessage("Supabase is not configured."); setCheckingSession(false); }
        return;
      }
      const params = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const linkError = params.get("error_description") || hashParams.get("error_description");
      if (linkError) {
        if (active) { setMessage(linkError.replace(/\+/g, " ")); setCheckingSession(false); }
        return;
      }
      const { data, error } = await supabase.auth.getSession();
      if (!active) return;
      if (error || !data.session) {
        setMessage("This password reset link is invalid or has expired. Request a new reset link and try again.");
        setValidSession(false);
      } else {
        setValidSession(true);
      }
      setCheckingSession(false);
    }
    void verifyRecoverySession();
    return () => { active = false; };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (password.length < 8) { setMessage("Password must contain at least 8 characters."); return; }
    if (password !== confirmPassword) { setMessage("Passwords do not match."); return; }
    if (!supabase) { setMessage("Supabase is not configured."); return; }

    setLoading(true);
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session) {
        throw new Error("Your reset session has expired. Request a new password reset link.");
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setSuccess(true);
      setPassword("");
      setConfirmPassword("");
      // Keep the recovery screen visible until the user chooses to return to sign-in.
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to update your password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="sign-in-screen">
      <section className="sign-in-card auth-card" aria-labelledby="reset-password-title">
        <img className="brand-mark" src={emblem} alt="" />
        <p className="eyebrow">Serrano’s Cap and Gown</p>
        {checkingSession ? (
          <><h1 id="reset-password-title">Verifying reset link</h1><p className="muted">Please wait while we verify your secure password reset session.</p></>
        ) : success ? (
          <><h1 id="reset-password-title">Password updated</h1><p className="muted">Your password has been changed successfully. You can now sign in using your new password.</p><button type="button" className="primary-button" onClick={onComplete}>Return to sign in</button></>
        ) : !validSession ? (
          <><h1 id="reset-password-title">Reset link unavailable</h1><p className="form-error" role="alert">{message}</p><button type="button" className="primary-button" onClick={onComplete}>Back to sign in</button></>
        ) : (
          <>
            <h1 id="reset-password-title">Choose a new password</h1>
            <p className="muted">Use at least 8 characters. Choose a password you haven’t used for this account before.</p>
            <form onSubmit={handleSubmit} className="auth-form">
              <label>New password
                <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
              </label>
              <label>Confirm new password
                <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
              </label>
              {message && <p className="form-error" role="alert">{message}</p>}
              <button className="primary-button" disabled={loading}>{loading ? "Updating password…" : "Update password"}</button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
