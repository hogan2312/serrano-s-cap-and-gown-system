import { useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { reportError, type DisplayError } from "../../lib/errors";
import { supabase } from "../../lib/supabase";

type Props = { onSignIn: (session: Session) => void; onForgotPassword: () => void };

export function SignInScreen({ onSignIn, onForgotPassword }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<DisplayError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setError({ message: "The sign-in service is not configured. Please contact your system administrator." } as DisplayError);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) throw signInError;
      if (!data.session) throw new Error("No active session was returned. Please try again.");
      onSignIn(data.session);
    } catch (caughtError) {
      setError(reportError("Sign-in failed", caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="sign-in-screen">
      <div className="auth-backdrop auth-backdrop--one" aria-hidden="true" />
      <div className="auth-backdrop auth-backdrop--two" aria-hidden="true" />
      <form className="sign-in-card" onSubmit={submit}>
        <header className="auth-brand">
          <div className="auth-brand__mark" aria-hidden="true">S</div>
          <div>
            <p className="auth-brand__name">Serrano’s</p>
            <p className="auth-brand__descriptor">Cap &amp; Gown Management</p>
          </div>
        </header>

        <div className="auth-intro">
          <p className="auth-kicker">WELCOME BACK</p>
          <h1>Sign in to your account</h1>
          <p>Manage your schools, students, inventory, and graduation preparations in one place.</p>
        </div>

        <div className="auth-fields">
          <label className="auth-field">
            <span>Account email</span>
            <input
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              type="email"
              autoComplete="username"
              placeholder="name@example.com"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          </label>

          <label className="auth-field">
            <span>Password</span>
            <div className="auth-password-wrap">
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                required
              />
              <button
                className="auth-password-toggle"
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </label>
        </div>

        <div className="auth-utility-row">
          <span>Secure account access</span>
          <button type="button" className="auth-link-button" onClick={onForgotPassword}>
            Forgot password?
          </button>
        </div>

        {error && (
          <div className="auth-error" role="alert">
            <strong>Unable to sign in</strong>
            <span>{error.message}</span>
            {error.code && <small>Reference: {error.code}</small>}
          </div>
        )}

        <button className="auth-submit" type="submit" disabled={submitting || !email.trim() || !password}>
          {submitting ? <><span className="auth-spinner" aria-hidden="true" />Signing in…</> : <>Sign in <span aria-hidden="true">→</span></>}
        </button>

        <p className="auth-footer">Serrano’s Cap &amp; Gown <span>•</span> Graduation Management System</p>
      </form>
    </main>
  );
}
