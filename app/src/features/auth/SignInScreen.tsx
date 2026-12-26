import { useId, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabase";
import { DEFAULT_LOGO as emblem } from "../../lib/appConfig";
import "../../styles/login.css";
import { useBranding } from "../../hooks/useAppSettings";

export interface SignInScreenProps {
  onSignIn: (session: Session) => void;
  onForgotPassword: () => void;
  logoSrc?: string;
}

export function SignInScreen({
  onSignIn,
  onForgotPassword,
  logoSrc = emblem,
}: SignInScreenProps) {
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();

  const branding = useBranding();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter both your account email and password.");
      return;
    }
    if (!supabase) {
      setError("Supabase is not configured. Check your environment variables.");
      return;
    }

    setSubmitting(true);
    setError(null);

    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setSubmitting(false);

    if (authError || !data.session) {
      setError(authError?.message || "Unable to sign in. Check your credentials.");
      return;
    }

    onSignIn(data.session);
  }

  return (
    <main className="scg-auth scg-auth--animated" aria-labelledby="scg-auth-title">
      <div className="scg-auth__frame">
        <aside className="scg-auth__rail" aria-label={branding.app_name}>
          <div className="scg-auth__brand scg-auth__enter scg-auth__enter--1">
            <img
              src={branding.logo || logoSrc}
              alt={branding.app_name}
              className="scg-auth__logo"
              width={40}
              height={40}
            />
            <span className="scg-auth__brand-name">{branding.app_name}</span>
          </div>

          <div className="scg-auth__statement scg-auth__enter scg-auth__enter--2">
            <h2 className="scg-auth__headline">
              Graduation season operations, kept in order.
            </h2>
            <p className="scg-auth__lead">
              Inventory, rentals, fittings, returns, and salary advances in a single workspace.
            </p>
          </div>

          <p className="scg-auth__rail-meta">
            Management System &middot; Internal Access
          </p>
        </aside>

        <section className="scg-auth__pane">
          <div className="scg-auth__form-wrap scg-auth__card">
            <header className="scg-auth__header scg-auth__enter scg-auth__enter--1">
              <div className="scg-auth__mobile-brand">
                <img
                  src={branding.logo || logoSrc}
                  alt={branding.app_name}
                  className="scg-auth__logo scg-auth__logo--mobile"
                  width={36}
                  height={36}
                />
                <span>{branding.app_name}</span>
              </div>
              <h1 id="scg-auth-title">Sign in</h1>
              <p>Use your account email and password to continue.</p>
            </header>

            <form
              className="scg-auth__form scg-auth__enter scg-auth__enter--2"
              onSubmit={handleSubmit}
              noValidate
              aria-describedby={error ? errorId : undefined}
            >
              {error && (
                <div id={errorId} role="alert" className="scg-auth__error scg-auth__feedback">
                  {error}
                </div>
              )}

              <div className="scg-auth__field">
                <label htmlFor={emailId}>Email</label>
                <input
                  id={emailId}
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="name@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>

              <div className="scg-auth__field">
                <div className="scg-auth__label-row">
                  <label htmlFor={passwordId}>Password</label>
                  <button
                    type="button"
                    className="scg-auth__link-btn"
                    onClick={onForgotPassword}
                    disabled={submitting}
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="scg-auth__password-wrap">
                  <input
                    id={passwordId}
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={submitting}
                    required
                  />
                  <button
                    type="button"
                    className="scg-auth__toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="scg-auth__submit"
                disabled={submitting}
              >
                {submitting ? "Signing in…" : "Sign in"}
              </button>
            </form>

            <p className="scg-auth__footnote scg-auth__enter scg-auth__enter--3">
              Email-based sign-in via Supabase. Contact your administrator if you need access.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
