import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSupabaseQuery } from "../../hooks/useSupabaseQuery";
import { ErrorState } from "../../components/ui/AsyncState";
import type { FormEvent } from "react";
import { getSupabaseClient } from "../../lib/supabase";
import { usePermissions } from "../../hooks/usePermissions";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { TablePagination } from "../../components/ui/TablePagination";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Skeleton } from "../../components/ui/Skeleton";
import { queryKeys } from "../../lib/query/queryKeys";
type ItemType = "gown" | "cap";
type Condition = "good" | "needs_repair" | "damaged";
type InventoryItem = {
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
type ModalKind = "stock" | "adjust" | "condition" | null;
type Notice = { kind: "success" | "error"; text: string } | null;
type CategoryFilter = "all" | "gown" | "cap";
type PendingConfirmation = "adjust" | "condition" | null;

const itemLabel = (item: InventoryItem) =>
  item.item_type === "cap"
    ? `${item.gown_color ?? "BLACK"} Cap`
    : `${item.gown_color ?? "BLACK"} Gown`;

const itemDetails = (item: InventoryItem) =>
  item.item_type === "cap"
    ? "Cap"
    : `Size ${item.gown_size ?? "—"} · ${String(item.classification ?? "—").toUpperCase()}`;

function errorMessage(error: unknown): string {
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

export default function InventoryPage() {
  const [activeTab, setActiveTab] = useState<"ready" | "repair" | "damaged">("ready");
  const client = getSupabaseClient();
  const { hasPermission } = usePermissions();
  const canManage =
    hasPermission("operations.manage") ||
    hasPermission("system.manage_configuration");
  const queryClient = useQueryClient();
  const inventoryQuery = useSupabaseQuery<InventoryItem[]>(
    queryKeys.inventory.items,
    async () => {
      const { data, error } = await client
        .from("inventory_items")
        .select(
          "id,item_type,gown_size,classification,gown_color,total_quantity,available_quantity,needs_repair_quantity,damaged_quantity,archived_at",
        )
        .is("archived_at", null)
        .order("item_type")
        .order("gown_color")
        .order("gown_size");
      if (error) throw error;
      return (data ?? []) as InventoryItem[];
    },
  );
  const items = inventoryQuery.data ?? [];
  const loading = inventoryQuery.isPending;
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [classificationFilter, setClassificationFilter] = useState<
    "all" | "new" | "old"
  >("all");
  const [colorFilter, setColorFilter] = useState<"all" | "black" | "white">(
    "all",
  );
  const [sizeSearch, setSizeSearch] = useState("");
  const [itemSearch, setItemSearch] = useState("");
  const [itemType, setItemType] = useState<ItemType>("gown");
  const [gownSize, setGownSize] = useState("");
  const [classification, setClassification] = useState("NEW");
  const [gownColor, setGownColor] = useState<"BLACK" | "WHITE">("BLACK");
  const [selectedItem, setSelectedItem] = useState("");
  const [quantity, setQuantity] = useState("");
  const [delta, setDelta] = useState("");
  const [remarks, setRemarks] = useState("");
  const [fromCondition, setFromCondition] = useState<Condition>("good");
  const [toCondition, setToCondition] = useState<Condition>("needs_repair");
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!inventoryQuery.isError) return;
    setNotice({ kind: "error", text: errorMessage(inventoryQuery.error) });
  }, [inventoryQuery.isError, inventoryQuery.error]);

  const gowns = useMemo(
    () => items.filter((item) => item.item_type === "gown"),
    [items],
  );
  const caps = useMemo(
    () => items.filter((item) => item.item_type === "cap"),
    [items],
  );
  const visibleItems = useMemo(
    () =>
      items.filter((item) => {
        if (activeTab === "ready" && item.available_quantity <= 0) return false;
        if (activeTab === "repair" && item.needs_repair_quantity <= 0) return false;
        if (activeTab === "damaged" && item.damaged_quantity <= 0) return false;
        if (categoryFilter !== "all" && item.item_type !== categoryFilter)
          return false;
        if (
          item.item_type === "gown" &&
          classificationFilter !== "all" &&
          String(item.classification).toLowerCase() !== classificationFilter
        )
          return false;
        if (
          colorFilter !== "all" &&
          String(item.gown_color ?? "black").toLowerCase() !== colorFilter
        )
          return false;
        if (sizeSearch.trim()) {
          if (item.item_type !== "gown") return false;
          if (!String(item.gown_size ?? "").includes(sizeSearch.trim())) return false;
        }
        if (itemSearch.trim()) {
          const term = itemSearch.trim().toLocaleLowerCase();
          const searchable = [itemLabel(item), itemDetails(item), item.item_type, item.gown_color, item.gown_size, item.classification]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase();
          if (!searchable.includes(term)) return false;
        }
        return true;
      }),
    [items, categoryFilter, classificationFilter, colorFilter, sizeSearch, itemSearch, activeTab],
  );
  const paginatedItems = visibleItems.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );
  useEffect(
    () => setPage(1),
    [categoryFilter, classificationFilter, colorFilter, sizeSearch, itemSearch, activeTab],
  );
  const selected = items.find((i) => i.id === selectedItem);
  const inventorySummary = useMemo(() => {
    return items.reduce(
      (summary, item) => ({
        total: summary.total + Number(item.total_quantity || 0),
        ready: summary.ready + Number(item.available_quantity || 0),
        repair: summary.repair + Number(item.needs_repair_quantity || 0),
        damaged: summary.damaged + Number(item.damaged_quantity || 0),
      }),
      { total: 0, ready: 0, repair: 0, damaged: 0 },
    );
  }, [items]);
  const sourceQuantity = selected
    ? Number(
        fromCondition === "good"
          ? selected.available_quantity
          : fromCondition === "needs_repair"
            ? selected.needs_repair_quantity
            : selected.damaged_quantity,
      )
    : 0;

  function resetModal() {
    setModal(null);
    setPendingConfirmation(null);
    setGownSize("");
    setClassification("NEW");
    setGownColor("BLACK");
    setSelectedItem("");
    setQuantity("");
    setDelta("");
    setRemarks("");
    setFromCondition("good");
    setToCondition("needs_repair");
  }

  async function submit(action: () => Promise<void>, success: string) {
    setSaving(true);
    setNotice(null);
    try {
      await action();
      resetModal();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      setNotice({ kind: "success", text: success });
    } catch (error) {
      setNotice({ kind: "error", text: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function saveStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit(async () => {
      const qty = Number(quantity);
      if (!Number.isInteger(qty) || qty < 1)
        throw new Error("Enter a positive whole-number quantity.");
      if (
        itemType === "gown" &&
        (!/^\d+$/.test(gownSize.trim()) ||
          Number(gownSize) < 20 ||
          Number(gownSize) > 60)
      )
        throw new Error("Gown size must be a whole number from 20 to 60.");
      const existing = items.find(
        (item) =>
          item.item_type === itemType &&
          String(item.gown_color ?? "BLACK").toUpperCase() === gownColor &&
          (itemType === "cap" ||
            (String(item.gown_size ?? "").trim().toLowerCase() ===
              gownSize.trim().toLowerCase() &&
              String(item.classification ?? "").toUpperCase() === classification)),
      );
      if (existing) {
        const { error } = await client.rpc("inventory_add_stock", {
          p_item_id: existing.id,
          p_quantity: qty,
          p_remarks: "Stock addition",
        });
        if (error) throw error;
      } else {
        const { error } = await client.rpc("inventory_create_item", {
          p_item_type: itemType,
          p_gown_size: itemType === "gown" ? gownSize.trim() : null,
          p_classification: itemType === "gown" ? classification : null,
          p_gown_color: gownColor,
          p_initial_quantity: qty,
        });
        if (error) throw error;
      }
    }, "Stock addition recorded.");
  }

  function saveAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const adjustment = Number(delta);
    if (!selectedItem) {
      setNotice({ kind: "error", text: "Select an inventory item first." });
      return;
    }
    if (!Number.isInteger(adjustment) || adjustment === 0) {
      setNotice({ kind: "error", text: "Enter a non-zero whole-number adjustment." });
      return;
    }
    if (!remarks.trim()) {
      setNotice({ kind: "error", text: "Provide a reason for the stock adjustment." });
      return;
    }
    setPendingConfirmation("adjust");
  }

  function saveCondition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requestedQuantity = Number(quantity);
    if (!selectedItem || !Number.isInteger(requestedQuantity) || requestedQuantity < 1 || requestedQuantity > sourceQuantity) {
      setNotice({ kind: "error", text: "Enter a valid quantity within the selected condition's available amount." });
      return;
    }
    if (fromCondition === toCondition) {
      setNotice({ kind: "error", text: "Choose a different destination condition." });
      return;
    }
    setPendingConfirmation("condition");
  }

  async function confirmInventoryChange() {
    const confirmation = pendingConfirmation;
    if (!confirmation) return;
    setPendingConfirmation(null);
    if (confirmation === "adjust") {
      await submit(async () => {
        const { error } = await client.rpc("inventory_adjust_stock", {
          p_item_id: selectedItem,
          p_quantity_delta: Number(delta),
          p_remarks: remarks.trim(),
        });
        if (error) throw error;
      }, "Physical stock adjustment recorded.");
      return;
    }
    await submit(async () => {
      const { error } = await client.rpc("inventory_update_condition", {
        p_item_id: selectedItem,
        p_from_condition: fromCondition,
        p_to_condition: toCondition,
        p_quantity: Number(quantity),
        p_remarks: remarks.trim() || null,
      });
      if (error) throw error;
    }, "Inventory condition updated.");
  }

  const renderRows = (rows: InventoryItem[]) =>
    rows.map((item) => (
      <tr key={item.id}>
        <td><strong>{itemLabel(item)}</strong><small className="inventory-item-detail">{itemDetails(item)}</small></td>
        <td>{item.total_quantity}</td>
        <td><strong>{item.available_quantity}</strong></td>
        <td>
          {canManage && <Button variant="outline" onClick={() => { setSelectedItem(item.id); setModal("condition"); }}>Inspect</Button>}
        </td>
      </tr>
    ));

  const attentionRows = paginatedItems.flatMap((item) => [
    ...(activeTab !== "damaged" && item.needs_repair_quantity > 0 ? [{ item, condition: "Needs repair", quantity: item.needs_repair_quantity }] : []),
    ...(activeTab !== "repair" && item.damaged_quantity > 0 ? [{ item, condition: "Damaged", quantity: item.damaged_quantity }] : []),
  ]);

  return (
    <div className="page-container inventory-page">
      <header className="page-heading inventory-heading">
        <div>
          <p className="eyebrow">Operations</p>
          <h1>Inventory</h1>
          <p className="muted">Manage ready-to-use stock, items needing repair, and damaged inventory.</p>
        </div>
      </header>

      {notice && (
        <div
          className={`inventory-notice inventory-notice--${notice.kind}`}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      <section className="scag-mobile-inventory-overview" aria-label="Inventory overview">
        <div className="scag-mobile-inventory-summary">
          <article><span>Total units</span><strong>{inventorySummary.total.toLocaleString("en-PH")}</strong></article>
          <article><span>Ready to use</span><strong>{inventorySummary.ready.toLocaleString("en-PH")}</strong></article>
          <article><span>Needs repair</span><strong>{inventorySummary.repair.toLocaleString("en-PH")}</strong></article>
          <article><span>Damaged</span><strong>{inventorySummary.damaged.toLocaleString("en-PH")}</strong></article>
        </div>
        <div className="scag-mobile-inventory-actions">
          <div><strong>Stock management</strong><span>{items.length} active inventory {items.length === 1 ? "item" : "items"}</span></div>
          {canManage && <Button onClick={() => { setItemType("gown"); setModal("stock"); }}>+ Add stock</Button>}
        </div>
        <p className="scag-mobile-inventory-note">Low-stock alerts and request tracking will appear here once their threshold and request workflows are connected to the verified database fields.</p>
      </section>

      <div className="inventory-view-tabs" role="tablist" aria-label="Inventory condition views">
        <button type="button" role="tab" aria-selected={activeTab === "ready"} className={activeTab === "ready" ? "is-active" : ""} onClick={() => { setActiveTab("ready"); setPage(1); }}>Ready-to-Use <span>{items.filter((item) => item.available_quantity > 0).length}</span></button>
        <button type="button" role="tab" aria-selected={activeTab === "repair"} className={activeTab === "repair" ? "is-active" : ""} onClick={() => { setActiveTab("repair"); setPage(1); }}>Needs Repair <span>{items.filter((item) => item.needs_repair_quantity > 0).length}</span></button>
        <button type="button" role="tab" aria-selected={activeTab === "damaged"} className={activeTab === "damaged" ? "is-active" : ""} onClick={() => { setActiveTab("damaged"); setPage(1); }}>Damaged <span>{items.filter((item) => item.damaged_quantity > 0).length}</span></button>
      </div>

      <div className="inventory-filter-panel" aria-label="Inventory filters">
        <label>
          <span>Item type</span>
          <Select value={categoryFilter} onChange={(e) => {
            setCategoryFilter(e.target.value as CategoryFilter);
            if (e.target.value !== "gown") setClassificationFilter("all");
          }}>
            <option value="all">All items ({items.length})</option>
            <option value="gown">Gowns ({gowns.length})</option>
            <option value="cap">Caps ({caps.length})</option>
          </Select>
        </label>
        <label>
          <span>Classification</span>
          <Select value={classificationFilter} disabled={categoryFilter === "cap"} onChange={(e) => setClassificationFilter(e.target.value as "all" | "new" | "old")}>
            <option value="all">All classifications</option>
            <option value="new">NEW</option>
            <option value="old">OLD</option>
          </Select>
        </label>
        <label>
          <span>Color</span>
          <Select value={colorFilter} onChange={(e) => setColorFilter(e.target.value as "all" | "black" | "white")}>
            <option value="all">All colors</option>
            <option value="black">Black</option>
            <option value="white">White</option>
          </Select>
        </label>
        <label>
          <span>Search size</span>
          <Input type="search" inputMode="numeric" value={sizeSearch} onChange={(e) => setSizeSearch(e.target.value.replace(/[^0-9]/g, ""))} placeholder="e.g. 30" aria-label="Search gown size" />
        </label>
        <label className="inventory-filter-panel__search">
          <span>Search inventory</span>
          <Input type="search" value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} placeholder="Search cap, gown, color, size…" aria-label="Search inventory items" />
        </label>
        {(categoryFilter !== "all" || classificationFilter !== "all" || colorFilter !== "all" || sizeSearch || itemSearch) && (
          <Button type="button" variant="outline" onClick={() => { setCategoryFilter("all"); setClassificationFilter("all"); setColorFilter("all"); setSizeSearch(""); setItemSearch(""); }}>Clear filters</Button>
        )}
      </div>
      {loading ? (
        <Card className="inventory-table-card" aria-label="Loading inventory">
          <div className="inventory-section-title">
            <div>
              <Skeleton width={190} height={20} />
              <div style={{ marginTop: 8 }}>
                <Skeleton width={280} height={12} />
              </div>
            </div>
          </div>
          <div
            className="inventory-mobile-list"
            aria-label="Loading inventory records"
          >
            {Array.from({ length: 3 }, (_, index) => (
              <article
                className="inventory-mobile-item"
                key={index}
                aria-hidden="true"
              >
                <Skeleton width="58%" height={18} />
                <Skeleton width="34%" height={12} />
                <div className="inventory-mobile-stock-grid">
                  <Skeleton height={22} />
                  <Skeleton height={22} />
                  <Skeleton height={22} />
                </div>
              </article>
            ))}
          </div>
          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead>
                <tr>
                  {[
                    "Item",
                    "Total",
                    "Ready to use",
                    "Needs repair",
                    "Damaged",
                    "Actions",
                  ].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 5 }, (_, index) => (
                  <tr key={index}>
                    {Array.from({ length: 4 }, (_, cell) => (
                      <td key={cell}>
                        <Skeleton width={cell === 0 ? 130 : 64} height={14} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : inventoryQuery.isError && !inventoryQuery.data ? (
        <Card className="inventory-table-card">
          <ErrorState
            title="Inventory information could not be loaded"
            message={errorMessage(inventoryQuery.error)}
            onRetry={() => void inventoryQuery.refetch()}
            retrying={inventoryQuery.isFetching}
          />
        </Card>
      ) : (
        <Card className="inventory-table-card">
          <div className="inventory-section-title">
            <div>
              <h2>
                {activeTab !== "ready" ? (activeTab === "repair" ? "Items needing repair" : "Damaged items") : categoryFilter === "all"
                  ? "All physical inventory"
                  : categoryFilter === "gown"
                    ? "Gown inventory"
                    : "Cap inventory"}
              </h2>
              <p className="muted">
                {visibleItems.length.toLocaleString("en-PH")} {visibleItems.length === 1 ? "matching record" : "matching records"}{activeTab === "ready" ? " · Items with available stock only" : activeTab === "repair" ? " · Items marked as needing repair" : " · Damaged inventory only"}.
                {itemSearch.trim() ? ` Search: “${itemSearch.trim()}”.` : ""}
              </p>
            </div>
            {canManage && <div className="inventory-heading-actions">
              <Button variant="outline" onClick={() => setModal("adjust")}>Adjust stock</Button>
              {activeTab === "ready" && <Button onClick={() => setModal("stock")}>+ Add stock</Button>}
            </div>}
          </div>
          {activeTab === "ready" && <><div className="inventory-mobile-list" aria-label="Ready-to-use inventory records">
            {paginatedItems.map((item) => (
              <article className="inventory-mobile-item" key={item.id}>
                <div className="inventory-mobile-item__heading">
                  <div><strong>{itemLabel(item)}</strong><span>{itemDetails(item)}</span></div>
                  <span className="inventory-mobile-total">{item.total_quantity}<small>Total</small></span>
                </div>
                <div className="inventory-mobile-stock-grid inventory-mobile-stock-grid--ready">
                  <div><strong>{item.available_quantity}</strong><span>Ready to use</span></div>
                </div>
                {canManage && <Button variant="outline" onClick={() => { setSelectedItem(item.id); setModal("condition"); }}>Inspect</Button>}
              </article>
            ))}
            {!visibleItems.length && <p className="inventory-mobile-empty">No matching inventory records.</p>}
          </div>
          <div className="inventory-table-wrap">
            <table className="inventory-table inventory-table--summary">
              <thead><tr><th>Item</th><th>Total</th><th>Ready to use</th><th>Actions</th></tr></thead>
              <tbody>{renderRows(paginatedItems)}{!visibleItems.length && <tr><td colSpan={4} className="inventory-empty">No matching inventory records.</td></tr>}</tbody>
            </table>
          </div>
          </>}
          {activeTab !== "ready" && <section className="inventory-attention-section inventory-attention-page" aria-labelledby="inventory-attention-title">
            <div className="inventory-section-title"><div><h2 id="inventory-attention-title">{activeTab === "repair" ? "Needs repair" : "Damaged inventory"}</h2><p className="muted">{activeTab === "repair" ? "Inspect repairable items and return restored quantities to ready-to-use stock." : "Damaged quantities are excluded from available stock and cannot be distributed."}</p></div></div>
            {attentionRows.length ? (
              <>
              <div className="inventory-mobile-list inventory-mobile-attention" aria-label="Damaged and repair inventory">
            {attentionRows.map(({ item, condition, quantity }) => <article className="inventory-mobile-item" key={`mobile-${item.id}-${condition}`}><strong>{itemLabel(item)}</strong><small className="inventory-item-detail">{itemDetails(item)}</small><span className={`inventory-condition-pill ${condition === "Damaged" ? "is-damaged" : "is-repair"}`}>{condition}: {quantity}</span>{canManage && <Button variant="outline" onClick={() => { setSelectedItem(item.id); setFromCondition(condition === "Needs repair" ? "needs_repair" : "damaged"); setToCondition(condition === "Damaged" ? "needs_repair" : "good"); setModal("condition"); }}>Inspect</Button>}</article>)}
          </div>
          <div className="inventory-table-wrap"><table className="inventory-table inventory-table--attention">
                <thead><tr><th>Item</th><th>Condition</th><th>Quantity</th><th>Action</th></tr></thead>
                <tbody>{attentionRows.map(({ item, condition, quantity }) => <tr key={`${item.id}-${condition}`}><td><strong>{itemLabel(item)}</strong><small className="inventory-item-detail">{itemDetails(item)}</small></td><td><span className={`inventory-condition-pill ${condition === "Damaged" ? "is-damaged" : "is-repair"}`}>{condition}</span></td><td><strong>{quantity}</strong></td><td>{canManage && <Button variant="outline" onClick={() => { setSelectedItem(item.id); setFromCondition(condition === "Needs repair" ? "needs_repair" : "damaged"); setToCondition(condition === "Damaged" ? "needs_repair" : "good"); setModal("condition"); }}>Inspect</Button>}</td></tr>)}</tbody>
              </table></div>
              </>
            ) : <p className="inventory-attention-empty">No items in this category match the current filters.</p>}
          </section>}
          {!loading && visibleItems.length > 0 && (
            <TablePagination
              total={visibleItems.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          )}
        </Card>
      )}

      <Modal
        open={modal === "stock"}
        title="Add stock"
        description="Record newly acquired or manufactured gowns/caps."
        onClose={resetModal}
      >
        <form className="inventory-form" onSubmit={saveStock}>
          <label>
            Item type
            <Select
              value={itemType}
              onChange={(e) => setItemType(e.target.value as ItemType)}
            >
              <option value="cap">Cap</option>
              <option value="gown">Gown</option>
            </Select>
          </label>
          <label>
            {itemType === "cap" ? "Cap color" : "Gown color"}
            <Select
              value={gownColor}
              onChange={(e) =>
                setGownColor(e.target.value as "BLACK" | "WHITE")
              }
            >
              <option value="BLACK">Black</option>
              <option value="WHITE">White</option>
            </Select>
          </label>
          {itemType === "gown" && (
            <>
              <label>
                Gown size
                <Input
                  type="number"
                  min="20"
                  max="60"
                  step="1"
                  value={gownSize}
                  onChange={(e) => setGownSize(e.target.value)}
                  placeholder="20–60"
                  required
                />
              </label>
              <label>
                Classification
                <Select
                  value={classification}
                  onChange={(e) => setClassification(e.target.value)}
                >
                  <option value="NEW">NEW</option>
                  <option value="OLD">OLD</option>
                </Select>
              </label>
            </>
          )}
          <label>
            {itemType === "cap"
              ? `Number of ${gownColor.toLowerCase()} caps to add`
              : "Number of gowns to add"}
            <Input
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </label>
          <div className="inventory-form-actions">
            <Button type="button" variant="outline" onClick={resetModal}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Add stock"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={modal === "adjust"}
        title="Adjust physical stock"
        description="Use this when the physical count differs from the recorded count. A reason is required."
        onClose={resetModal}
      >
        <form className="inventory-form" onSubmit={saveAdjustment}>
          <label>
            Inventory item
            <Select
              value={selectedItem}
              onChange={(e) => setSelectedItem(e.target.value)}
              required
            >
              <option value="">Select inventory item</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {itemLabel(i)} · Ready: {i.available_quantity}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Adjustment quantity
            <Input
              type="number"
              step="1"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              placeholder="e.g. 5 or -2"
              required
            />
          </label>
          <label>
            Reason
            <Input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              required
              placeholder="Physical count correction"
            />
          </label>
          <div className="inventory-form-actions">
            <Button type="button" variant="outline" onClick={resetModal}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save adjustment"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={modal === "condition"}
        title="Update item condition"
        description="Record post-graduation inspection results or return repaired items to ready-to-use stock."
        onClose={resetModal}
      >
        <form className="inventory-form" onSubmit={saveCondition}>
          <label>
            Inventory item
            <Select
              value={selectedItem}
              onChange={(e) => setSelectedItem(e.target.value)}
              required
            >
              <option value="">Select inventory item</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {itemLabel(i)}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Current condition
            <Select
              value={fromCondition}
              onChange={(e) => {
                const v = e.target.value as Condition;
                setFromCondition(v);
                setToCondition(v === "good" ? "needs_repair" : v === "damaged" ? "needs_repair" : "good");
              }}
            >
              <option value="good">
                Ready to use ({selected?.available_quantity ?? 0})
              </option>
              <option value="needs_repair">
                Needs repair ({selected?.needs_repair_quantity ?? 0})
              </option>
              <option value="damaged">
                Damaged ({selected?.damaged_quantity ?? 0})
              </option>
            </Select>
          </label>
          <label>
            New condition
            <Select
              value={toCondition}
              onChange={(e) => setToCondition(e.target.value as Condition)}
            >
              {fromCondition === "good" ? (
                <><option value="needs_repair">Needs repair</option><option value="damaged">Damaged</option></>
              ) : fromCondition === "needs_repair" ? (
                <option value="good">Ready to use (repaired)</option>
              ) : (
                <><option value="needs_repair">Needs repair</option><option value="good">Ready to use</option></>
              )}
            </Select>
          </label>
          <label>
            Quantity
            <Input
              type="number"
              min="1"
              max={sourceQuantity}
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </label>
          <small className="muted">
            Quantity in selected current condition: {sourceQuantity}
          </small>
          <label>
            Remarks
            <Input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Inspection result / repair completed"
            />
          </label>
          <div className="inventory-form-actions">
            <Button type="button" variant="outline" onClick={resetModal}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                saving ||
                !selectedItem ||
                Number(quantity) > sourceQuantity ||
                fromCondition === toCondition
              }
            >
              {saving ? "Saving…" : "Save condition"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={pendingConfirmation !== null}
        title={pendingConfirmation === "adjust" ? "Confirm stock adjustment" : "Confirm condition update"}
        message={pendingConfirmation === "adjust"
          ? `You are about to change ${selected ? itemLabel(selected) : "the selected item"} by ${Number(delta) > 0 ? "+" : ""}${delta} units.`
          : `You are about to move ${quantity || "0"} ${selected ? itemLabel(selected) : "selected item"} units from ${fromCondition.replaceAll("_", " ")} to ${toCondition.replaceAll("_", " ")}.`}
        impactSummary={pendingConfirmation === "adjust"
          ? `Reason: ${remarks.trim() || "Not provided"}. This changes the recorded physical stock balance.`
          : "This changes the quantity assigned to each condition category and affects ready-to-use stock."}
        confirmLabel={pendingConfirmation === "adjust" ? "Confirm adjustment" : "Confirm condition update"}
        loading={saving}
        onConfirm={() => void confirmInventoryChange()}
        onCancel={() => setPendingConfirmation(null)}
      />
    </div>
  );
}
