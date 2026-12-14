import { useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { reportError, type DisplayError } from "../../lib/errors";
import { supabase } from "../../lib/supabase";

type Props = { onSignIn: (session: Session) => void; onForgotPassword: () => void };

export function SignInScreen({ onSignIn, onForgotPassword }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<DisplayError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setSubmitting(true);
    setError(null);
    try {
      const { data, error: signInError } =
        await supabase.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
      if (!data.session)
        throw new Error("Supabase returned no session after sign-in.");
      onSignIn(data.session);
    } catch (caughtError) {
      setError(reportError("Sign-in failed", caughtError));
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <main className="sign-in-screen">
      <form className="sign-in-card" onSubmit={submit}>
        <div className="brand-mark">S</div>
        <p className="eyebrow">Serrano’s Cap and Gown</p>
        <h1>Welcome back</h1>
        <p className="muted">
          Sign in to manage the current graduation season.
        </p>
        <label>
          Account email
          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            autoComplete="email"
            required
          />
        </label>
        <label>
          Password
          <input
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error.message}
            {error.code && <small>Error code: {error.code}</small>}
          </p>
        )}
        <button className="primary-button" disabled={submitting}>
          {submitting ? "Signing in…" : "Sign in"}
        </button>
        <button type="button" className="auth-link-button" onClick={onForgotPassword}>
          Forgot your password?
        </button>
        <p className="tiny-note">
          The initial app uses email-based sign-in from Supabase. A
          username-to-account sign-in flow will be added after the profile setup
          endpoint is implemented.
        </p>
      </form>
    </main>
  );
}
