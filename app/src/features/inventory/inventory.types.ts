// Domain and UI state types for inventory management.

export type ItemType = "gown" | "cap";
export type Condition = "good" | "needs_repair" | "damaged";
export type InventoryItem = {
  id: string;
  item_type: ItemType;
  gown_size: string | null;
  classification: string | null;
  gown_color: "BLACK" | "WHITE" | null;
  total_quantity: number;
  available_quantity: number;
  needs_repair_quantity: number;
  damaged_quantity: number;
  archived_at: string | null;
};
export type ModalKind = "stock" | "adjust" | "condition" | null;
export type Notice = { kind: "success" | "error"; text: string } | null;
export type CategoryFilter = "all" | "gown" | "cap";
export type PendingConfirmation = "adjust" | "condition" | null;

