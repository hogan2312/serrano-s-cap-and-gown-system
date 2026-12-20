import { useNavigate } from "react-router-dom";
import { BrandMark } from "./layout/BrandMark";
import { Button } from "./ui/Button";

export function PageNotFound() {
  const navigate = useNavigate();
  const requestedPath = `${window.location.pathname}${window.location.search}`;

  return (
    <section className="scag-not-found" aria-labelledby="scag-not-found-title">
      <div className="scag-not-found__brand"><BrandMark /></div>
      <div className="scag-not-found__card">
        <span className="scag-not-found__code" aria-hidden="true">404</span>
        <p className="eyebrow">Wrong hallway, right campus</p>
        <h1 id="scag-not-found-title">We couldn't find that page.</h1>
        <p className="scag-not-found__description">
          This SCAG page may have moved, the link may be outdated, or the address may have been entered incorrectly.
        </p>
        <div className="scag-not-found__path">
          <span>Requested address</span>
          <code>{requestedPath}</code>
        </div>
        <div className="scag-not-found__actions">
          <Button type="button" variant="primary" onClick={() => navigate("/dashboard", { replace: true })}>
            Go to Dashboard
          </Button>
          <Button type="button" variant="secondary" onClick={() => {
            if (window.history.length > 1) navigate(-1);
            else navigate("/dashboard", { replace: true });
          }}>
            Go Back
          </Button>
        </div>
        <p className="scag-not-found__help">If you followed a saved link, ask an administrator to confirm the page address.</p>
      </div>
    </section>
  );
}
