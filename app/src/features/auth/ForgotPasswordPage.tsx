import { DEFAULT_LOGO as emblem } from "../../lib/appConfig";
import { useState } from "react";
import { supabase } from "../../lib/supabase";
import "../../styles/auth-clay.css";

type Props = { onBackToSignIn: () => void };

export default function ForgotPasswordPage({ onBackToSignIn }: Props) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setError("Supabase is not configured. Please contact your system administrator.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const redirectTo = `${window.location.origin}/?auth=reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo },
      );
      if (resetError) throw resetError;
      // Keep the response generic so the page does not disclose whether an email is registered.
      setSent(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to send the password reset email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="sign-in-screen">
      <section className="sign-in-card auth-card" aria-labelledby="forgot-password-title">
        <img className="brand-mark" src={emblem} alt="" />
        <p className="eyebrow">Serrano’s Cap and Gown</p>
        {sent ? (
          <>
            <h1 id="forgot-password-title">Check your email</h1>
            <p className="muted">If an account exists for <strong>{email}</strong>, we’ve sent a password reset link. Check your inbox and spam folder.</p>
            <button type="button" className="primary-button" onClick={onBackToSignIn}>Back to sign in</button>
          </>
        ) : (
          <>
            <h1 id="forgot-password-title">Forgot password?</h1>
            <p className="muted">Enter the email address associated with your SCAG account. We’ll send you a secure link to choose a new password.</p>
            <form onSubmit={handleSubmit} className="auth-form">
              <label>Account email
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="primary-button" disabled={loading}>{loading ? "Sending link…" : "Send reset link"}</button>
            </form>
            <button type="button" className="auth-link-button" onClick={onBackToSignIn}>Back to sign in</button>
          </>
        )}
      </section>
    </main>
  );
}
