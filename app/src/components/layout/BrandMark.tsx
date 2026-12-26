import { DEFAULT_LOGO as emblem } from "../../lib/appConfig";
import { useBranding } from "../../hooks/useAppSettings";
import { DEFAULT_APP_NAME } from "../../lib/appConfig";

export function BrandMark() {
  const { app_name, tagline, logo } = useBranding();
  return (
    <div className="app-brand" aria-label={`${app_name} Management System`}>
      <img className="app-brand__mark" src={logo || emblem} alt="" aria-hidden="true" />
      <span className="app-brand__words">
        <strong>{app_name === DEFAULT_APP_NAME ? "Serrano’s" : app_name}</strong>
        <small>{tagline}</small>
      </span>
    </div>
  );
}
