import type { Page } from "../../types/navigation";
import { navigation } from "../../types/navigation";
export function PlaceholderPage({ page }: { page: Page }) {
  const label = navigation.find((item) => item.id === page)?.label ?? page;
  return (
    <div className="placeholder-page">
      <p className="eyebrow">Module</p>
      <h1>{label}</h1>
      <p>
        This module is the next interface to connect to the protected database
        tables.
      </p>
      <div className="placeholder-box">
        The database foundation is ready; this screen will be built after the
        first Supabase project is connected and migration is applied.
      </div>
    </div>
  );
}
