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
import { Skeleton } from "../../components/ui/Skeleton";
import { queryKeys } from "../../lib/query/queryKeys";
type ItemType = "gown" | "cap";
type Condition = "good" | "needs_repair" | "damaged";
type InventoryItem = {
  id: string;
  item_type: ItemType;
  gown_size: string | null;
  classification: string | null;
  total_quantity: number;
  available_quantity: number;
  needs_repair_quantity: number;
  damaged_quantity: number;
  archived_at: string | null;
};
type ModalKind = "stock" | "adjust" | "condition" | null;
type Notice = { kind: "success" | "error"; text: string } | null;
type CategoryFilter = "all" | "gown" | "cap";

const itemLabel = (item: InventoryItem) =>
  item.item_type === "cap"
    ? "Caps"
    : `Gown ${item.gown_size ?? "—"} · ${String(item.classification ?? "—").toUpperCase()}`;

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
  const client = getSupabaseClient();
  const { hasPermission } = usePermissions();
  const canManage =
    hasPermission("operations.manage") ||
    hasPermission("system.manage_configuration");
  const queryClient = useQueryClient();
  const inventoryQuery = useSupabaseQuery<InventoryItem[]>(queryKeys.inventory.items, async () => {
      const { data, error } = await client
        .from("inventory_items")
        .select(
          "id,item_type,gown_size,classification,total_quantity,available_quantity,needs_repair_quantity,damaged_quantity,archived_at",
        )
        .is("archived_at", null)
        .order("item_type")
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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [classificationFilter, setClassificationFilter] = useState<
    "all" | "new" | "old"
  >("all");
  const [itemType, setItemType] = useState<ItemType>("gown");
  const [gownSize, setGownSize] = useState("");
  const [classification, setClassification] = useState("NEW");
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
        if (categoryFilter !== "all" && item.item_type !== categoryFilter)
          return false;
        if (
          categoryFilter === "gown" &&
          classificationFilter !== "all" &&
          String(item.classification).toLowerCase() !== classificationFilter
        )
          return false;
        return true;
      }),
    [items, categoryFilter, classificationFilter],
  );
  const paginatedItems = visibleItems.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );
  useEffect(() => setPage(1), [categoryFilter, classificationFilter]);
  const selected = items.find((i) => i.id === selectedItem);
  const sourceQuantity = selected
    ? Number(
        fromCondition === "good"
          ? selected.available_quantity
          : selected.needs_repair_quantity,
      )
    : 0;

  function resetModal() {
    setModal(null);
    setGownSize("");
    setClassification("NEW");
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
      const existing = items.find(
        (item) =>
          item.item_type === itemType &&
          (itemType === "cap" ||
            (String(item.gown_size ?? "")
              .trim()
              .toLowerCase() === gownSize.trim().toLowerCase() &&
              String(item.classification ?? "").toUpperCase() ===
                classification)),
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
          p_initial_quantity: qty,
        });
        if (error) throw error;
      }
    }, "Stock addition recorded.");
  }

  async function saveAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit(async () => {
      const { error } = await client.rpc("inventory_adjust_stock", {
        p_item_id: selectedItem,
        p_quantity_delta: Number(delta),
        p_remarks: remarks,
      });
      if (error) throw error;
    }, "Physical stock adjustment recorded.");
  }

  async function saveCondition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit(async () => {
      const { error } = await client.rpc("inventory_update_condition", {
        p_item_id: selectedItem,
        p_from_condition: fromCondition,
        p_to_condition: toCondition,
        p_quantity: Number(quantity),
        p_remarks: remarks || null,
      });
      if (error) throw error;
    }, "Inventory condition updated.");
  }

  const renderRows = (rows: InventoryItem[]) =>
    rows.map((item) => (
      <tr key={item.id}>
        <td>
          <strong>{itemLabel(item)}</strong>
        </td>
        <td>{item.total_quantity}</td>
        <td>{item.available_quantity}</td>
        <td>{item.needs_repair_quantity}</td>
        <td>{item.damaged_quantity}</td>
        <td>
          {canManage && (
            <Button
              variant="outline"
              onClick={() => {
                setSelectedItem(item.id);
                setModal("condition");
              }}
            >
              Inspect / update
            </Button>
          )}
        </td>
      </tr>
    ));

  return (
    <div className="page-container inventory-page">
      <header className="page-heading inventory-heading">
        <div>
          <p className="eyebrow">Operations</p>
          <h1>Inventory</h1>
          <p className="muted">
            Physical gown and cap counts by size and condition. School
            deliveries do not change these quantities.
          </p>
        </div>
        {canManage && (
          <div className="inventory-heading-actions">
            <Button variant="outline" onClick={() => setModal("adjust")}>
              Adjust stock
            </Button>
            <Button onClick={() => setModal("stock")}>+ Add stock</Button>
          </div>
        )}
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

      <div
        className="inventory-filter-bar"
        role="group"
        aria-label="Filter inventory by item type"
      >
        {[
          { value: "all", label: `All items (${items.length})` },
          { value: "gown", label: `Gowns (${gowns.length})` },
          { value: "cap", label: `Caps (${caps.length})` },
        ].map((filter) => (
          <button
            key={filter.value}
            type="button"
            className={categoryFilter === filter.value ? "active" : ""}
            aria-pressed={categoryFilter === filter.value}
            onClick={() => {
              setCategoryFilter(filter.value as CategoryFilter);
              setClassificationFilter("all");
            }}
          >
            {filter.label}
          </button>
        ))}
      </div>
      {categoryFilter === "gown" && (
        <div
          className="inventory-filter-bar inventory-subfilters"
          role="group"
          aria-label="Filter gowns by classification"
        >
          {[
            { value: "all", label: "All classifications" },
            { value: "new", label: "NEW" },
            { value: "old", label: "OLD" },
          ].map((filter) => (
            <button
              key={filter.value}
              type="button"
              className={classificationFilter === filter.value ? "active" : ""}
              aria-pressed={classificationFilter === filter.value}
              onClick={() =>
                setClassificationFilter(filter.value as "all" | "new" | "old")
              }
            >
              {filter.label}
            </button>
          ))}
        </div>
      )}
      {loading ? (
        <Card className="inventory-table-card" aria-label="Loading inventory">
          <div className="inventory-section-title">
            <div>
              <Skeleton width={190} height={20} />
              <div style={{ marginTop: 8 }}><Skeleton width={280} height={12} /></div>
            </div>
          </div>
          <div className="inventory-mobile-list" aria-label="Loading inventory records">
            {Array.from({ length: 3 }, (_, index) => <article className="inventory-mobile-item" key={index} aria-hidden="true">
              <Skeleton width="58%" height={18} />
              <Skeleton width="34%" height={12} />
              <div className="inventory-mobile-stock-grid"><Skeleton height={22} /><Skeleton height={22} /><Skeleton height={22} /></div>
            </article>)}
          </div>
          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead><tr>{["Item", "Total", "Ready to use", "Needs repair", "Damaged", "Actions"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
              <tbody>{Array.from({ length: 5 }, (_, index) => (
                <tr key={index}>{Array.from({ length: 6 }, (_, cell) => <td key={cell}><Skeleton width={cell === 0 ? 130 : 64} height={14} /></td>)}</tr>
              ))}</tbody>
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
                {categoryFilter === "all"
                  ? "All physical inventory"
                  : categoryFilter === "gown"
                    ? "Gown inventory"
                    : "Cap inventory"}
              </h2>
              <p className="muted">
                Showing {visibleItems.length}{" "}
                {visibleItems.length === 1 ? "record" : "records"}. Quantities
                change only through stock intake, physical adjustments, and
                condition inspections.
              </p>
            </div>
          </div>
          <div className="inventory-mobile-list" aria-label="Inventory records">
            {paginatedItems.map((item) => <article className="inventory-mobile-item" key={item.id}>
              <div className="inventory-mobile-item__heading"><div><strong>{itemLabel(item)}</strong><span>{item.item_type === "cap" ? "Cap inventory" : `Size ${item.gown_size ?? "—"} · ${String(item.classification ?? "—").toUpperCase()}`}</span></div><span className="inventory-mobile-total">{item.total_quantity}<small>Total</small></span></div>
              <div className="inventory-mobile-stock-grid"><div><strong>{item.available_quantity}</strong><span>Ready to use</span></div><div><strong>{item.needs_repair_quantity}</strong><span>Needs repair</span></div><div><strong>{item.damaged_quantity}</strong><span>Damaged</span></div></div>
              {canManage && <Button variant="outline" onClick={() => { setSelectedItem(item.id); setModal("condition"); }}>Inspect / update</Button>}
            </article>)}
            {!visibleItems.length && <p className="inventory-mobile-empty">No matching inventory records.</p>}
          </div>
          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead>
                <tr>
                  {categoryFilter === "cap" ? (
                    <th>Item</th>
                  ) : (
                    <>
                      <th>
                        {categoryFilter === "all"
                          ? "Item"
                          : "Gown size / classification"}
                      </th>
                    </>
                  )}
                  <th>Total</th>
                  <th>Ready to use</th>
                  <th>Needs repair</th>
                  <th>Damaged</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {renderRows(paginatedItems)}
                {!visibleItems.length && (
                  <tr>
                    <td colSpan={6} className="inventory-empty">
                      No matching inventory records.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {!loading && visibleItems.length > 0 && (
        <TablePagination
          total={visibleItems.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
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
          {itemType === "gown" && (
            <>
              <label>
                Gown size
                <Input
                  value={gownSize}
                  onChange={(e) => setGownSize(e.target.value)}
                  placeholder="e.g. 28"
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
              ? "Number of caps to add"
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
                setToCondition(v === "good" ? "needs_repair" : "good");
              }}
            >
              <option value="good">
                Ready to use ({selected?.available_quantity ?? 0})
              </option>
              <option value="needs_repair">
                Needs repair ({selected?.needs_repair_quantity ?? 0})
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
                <>
                  <option value="needs_repair">Needs repair</option>
                  <option value="damaged">Damaged</option>
                </>
              ) : (
                <option value="good">Ready to use (repaired)</option>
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
    </div>
  );
}
