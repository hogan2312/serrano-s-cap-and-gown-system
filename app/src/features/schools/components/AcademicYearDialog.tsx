import type { FormEvent } from "react";
import { Button } from "../../../components/ui/Button";
import { FormField } from "../../../components/ui/FormField";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { Select } from "../../../components/ui/Select";
import type { AcademicYear } from "../schools.types";

type AcademicYearDialogProps = {
  open: boolean;
  yearValue: string;
  onYearValueChange: (value: string) => void;
  copyFromYearId: string;
  onCopyFromYearChange: (value: string) => void;
  activeYears: AcademicYear[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

/** Controlled academic-year creation dialog; persistence stays in the page. */
export function AcademicYearDialog({
  open,
  yearValue,
  onYearValueChange,
  copyFromYearId,
  onCopyFromYearChange,
  activeYears,
  busy,
  onClose,
  onSubmit,
}: AcademicYearDialogProps) {
  return (
    <Modal
      open={open}
      title="Add academic year"
      description="Choose the starting year. SCAG will automatically generate the following year."
      onClose={onClose}
    >
      <form className="schools-form" onSubmit={(event) => void onSubmit(event)}>
        <FormField
          label="Starting year"
          htmlFor="academic-year-number"
          hint="Enter the first year only, e.g. 2026."
        >
          <Input
            id="academic-year-number"
            type="number"
            min="2000"
            max="2199"
            step="1"
            value={yearValue}
            onChange={(event) => onYearValueChange(event.target.value)}
            required
          />
        </FormField>
        <div className="schools-year-preview">
          <span className="eyebrow">ACADEMIC YEAR PREVIEW</span>
          <strong>
            {/^[0-9]{4}$/.test(yearValue)
              ? `${yearValue}-${Number(yearValue) + 1}`
              : "Enter a valid starting year"}
          </strong>
          <small>This exact format will be saved automatically.</small>
        </div>
        <FormField
          label="Copy school setup from"
          htmlFor="copy-from-year"
          hint="Copies school assignments, gown classifications, and sections. Existing school records are reused."
        >
          <Select
            id="copy-from-year"
            value={copyFromYearId}
            onChange={(event) => onCopyFromYearChange(event.target.value)}
          >
            <option value="">Start with an empty year</option>
            {activeYears.map((year) => (
              <option key={year.id} value={year.id}>{year.name}</option>
            ))}
          </Select>
        </FormField>
        <div className="ui-modal__actions">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? "Creating..." : "Create Year"}</Button>
        </div>
      </form>
    </Modal>
  );
}
