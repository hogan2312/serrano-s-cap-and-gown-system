import type { FormEvent } from "react";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { Select } from "../../../components/ui/Select";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { itemLabel } from "../inventory.utils";
import type { Condition, InventoryItem, ItemType, ModalKind, PendingConfirmation } from "../inventory.types";

export interface InventoryDialogsProps {
  modal: ModalKind;
  pendingConfirmation: PendingConfirmation;
  items: InventoryItem[];
  itemType: ItemType;
  setItemType: (value: ItemType) => void;
  gownColor: "BLACK" | "WHITE";
  setGownColor: (value: "BLACK" | "WHITE") => void;
  gownSize: string;
  setGownSize: (value: string) => void;
  classification: string;
  setClassification: (value: string) => void;
  quantity: string;
  setQuantity: (value: string) => void;
  selectedItem: string;
  setSelectedItem: (value: string) => void;
  delta: string;
  setDelta: (value: string) => void;
  remarks: string;
  setRemarks: (value: string) => void;
  fromCondition: Condition;
  setFromCondition: (value: Condition) => void;
  toCondition: Condition;
  setToCondition: (value: Condition) => void;
  selected: InventoryItem | undefined;
  sourceQuantity: number;
  saving: boolean;
  resetModal: () => void;
  saveStock: (event: FormEvent<HTMLFormElement>) => void;
  saveAdjustment: (event: FormEvent<HTMLFormElement>) => void;
  saveCondition: (event: FormEvent<HTMLFormElement>) => void;
  confirmInventoryChange: () => void;
  setPendingConfirmation: (value: PendingConfirmation) => void;
}

export function InventoryDialogs(props: InventoryDialogsProps) {
  const {
    modal, pendingConfirmation, items, itemType, setItemType, gownColor, setGownColor,
    gownSize, setGownSize, classification, setClassification, quantity, setQuantity,
    selectedItem, setSelectedItem, delta, setDelta, remarks, setRemarks, fromCondition,
    setFromCondition, toCondition, setToCondition, selected, sourceQuantity, saving,
    resetModal, saveStock, saveAdjustment, saveCondition, confirmInventoryChange,
    setPendingConfirmation,
  } = props;

  return (
    <>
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
    </>
  );
}
