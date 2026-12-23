// Pure inventory display and error-formatting helpers.
import type { InventoryItem } from "./inventory.types";

export const itemLabel = (item: InventoryItem) =>
  item.item_type === "cap"
    ? `${item.gown_color ?? "BLACK"} Cap`
    : `${item.gown_color ?? "BLACK"} Gown`;

export const itemDetails = (item: InventoryItem) =>
  item.item_type === "cap"
    ? "Cap"
    : `Size ${item.gown_size ?? "—"} · ${String(item.classification ?? "—").toUpperCase()}`;

export function errorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const e = error as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
    };
    const message =
      typeof e.message === "string"
        ? e.message
        : "The transaction could not be saved.";
    const extra = [e.details, e.hint]
      .filter((v) => typeof v === "string" && v.trim())
      .join(" ");
    return `${message}${extra ? ` ${extra}` : ""}${typeof e.code === "string" ? ` (Code: ${e.code})` : ""}`;
  }
  return error instanceof Error
    ? error.message
    : "The transaction could not be saved.";
}


export type InventoryViewFilters = {
  activeTab: "ready" | "repair" | "damaged";
  categoryFilter: "all" | "gown" | "cap";
  classificationFilter: "all" | "new" | "old";
  colorFilter: "all" | "black" | "white";
  sizeSearch: string;
  itemSearch: string;
};

/** Applies the inventory page's view filters without coupling them to React state. */
export function filterInventoryItems(
  items: InventoryItem[],
  filters: InventoryViewFilters,
): InventoryItem[] {
  const { activeTab, categoryFilter, classificationFilter, colorFilter, sizeSearch, itemSearch } = filters;
  const normalizedSize = sizeSearch.trim();
  const normalizedSearch = itemSearch.trim().toLocaleLowerCase();

  return items.filter((item) => {
    if (activeTab === "ready" && item.available_quantity <= 0) return false;
    if (activeTab === "repair" && item.needs_repair_quantity <= 0) return false;
    if (activeTab === "damaged" && item.damaged_quantity <= 0) return false;
    if (categoryFilter !== "all" && item.item_type !== categoryFilter) return false;
    if (item.item_type === "gown" && classificationFilter !== "all" && String(item.classification).toLowerCase() !== classificationFilter) return false;
    if (colorFilter !== "all" && String(item.gown_color ?? "black").toLowerCase() !== colorFilter) return false;
    if (normalizedSize && (item.item_type !== "gown" || !String(item.gown_size ?? "").includes(normalizedSize))) return false;
    if (normalizedSearch) {
      const searchable = [itemLabel(item), itemDetails(item), item.item_type, item.gown_color, item.gown_size, item.classification]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      if (!searchable.includes(normalizedSearch)) return false;
    }
    return true;
  });
}

export function summarizeInventory(items: InventoryItem[]) {
  return items.reduce(
    (summary, item) => ({
      total: summary.total + Number(item.total_quantity || 0),
      ready: summary.ready + Number(item.available_quantity || 0),
      repair: summary.repair + Number(item.needs_repair_quantity || 0),
      damaged: summary.damaged + Number(item.damaged_quantity || 0),
    }),
    { total: 0, ready: 0, repair: 0, damaged: 0 },
  );
}
