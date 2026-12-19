import { useId, useState } from "react";
import { supabase } from "../lib/supabase";

export interface LoginPageProps {
  onSuccess?: () => void;
  onForgotPassword?: () => void;
}

export function LoginPage({ onSuccess, onForgotPassword }: LoginPageProps) {
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter both your account email and password.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setResetMessage(null);

    if (!supabase) {
      setError("Supabase is not configured. Check your environment variables.");
      return;
    }
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setSubmitting(false);

    if (authError) {
      setError(
        authError.message || "Unable to sign in. Check your credentials.",
      );
      return;
    }

    onSuccess?.();
  }

  async function handleForgotPassword() {
    if (onForgotPassword) {
      onForgotPassword();
      return;
    }

    if (!email.trim()) {
      setError("Enter your account email first so we can send a reset link.");
      return;
    }
    if (!supabase) {
      setError("Supabase is not configured. Check your environment variables.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setResetMessage(null);

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo: `${window.location.origin}/reset-password` },
    );

    setSubmitting(false);

    if (resetError) {
      setError(resetError.message || "Could not send reset email.");
      return;
    }

    setResetMessage("Check your email for a password reset link.");
  }

  return (
    <main className="scg-login" aria-labelledby="scg-login-title">
      <div className="scg-login__shell">
        <aside className="scg-login__brand" aria-label="Serrano's Cap and Gown">
          <div className="scg-login__monogram" aria-hidden="true">
            S
          </div>
          <p className="scg-login__eyebrow">Serrano&apos;s Cap and Gown</p>
          <h2 className="scg-login__hero">
            Manage the current graduation season with clarity.
          </h2>
          <p className="scg-login__hero-copy">
            Track gown inventory, rentals, fittings, and salary advances from
            one place.
          </p>

          <dl className="scg-login__highlights">
            <div>
              <dt>Season Ops</dt>
              <dd>Inventory &amp; returns in sync</dd>
            </div>
            <div>
              <dt>Finance</dt>
              <dd>Guarded salary advances &amp; voids</dd>
            </div>
          </dl>
        </aside>

        <section className="scg-login__panel">
          <div className="scg-login__card">
            <header className="scg-login__header">
              <div className="scg-login__mobile-brand" aria-hidden="true">
                <span className="scg-login__monogram scg-login__monogram--sm">
                  S
                </span>
                <span>Serrano&apos;s Cap and Gown</span>
              </div>
              <h1 id="scg-login-title">Welcome back</h1>
              <p>Sign in to manage the current graduation season.</p>
            </header>

            <form
              className="scg-login__form"
              onSubmit={handleSubmit}
              noValidate
              aria-describedby={error ? errorId : undefined}
            >
              {error && (
                <div
                  id={errorId}
                  role="alert"
                  className="scg-login__alert scg-login__alert--error"
                >
                  {error}
                </div>
              )}

              {resetMessage && (
                <div
                  role="status"
                  className="scg-login__alert scg-login__alert--info"
                >
                  {resetMessage}
                </div>
              )}

              <div className="scg-login__field">
                <label htmlFor={emailId}>Account email</label>
                <input
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>

              <div className="scg-login__field">
                <div className="scg-login__label-row">
                  <label htmlFor={passwordId}>Password</label>
                  <button
                    type="button"
                    className="scg-login__text-btn"
                    onClick={handleForgotPassword}
                    disabled={submitting}
                  >
                    Forgot your password?
                  </button>
                </div>
                <div className="scg-login__password-wrap">
                  <input
                    id={passwordId}
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={submitting}
                    required
                  />
                  <button
                    type="button"
                    className="scg-login__toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="scg-login__submit"
                disabled={submitting}
              >
                {submitting ? "Signing in…" : "Sign in"}
              </button>
            </form>

            <p className="scg-login__note">
              Uses email-based sign-in via Supabase. Username-to-account sign-in
              can be added after the profile setup endpoint is ready.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
