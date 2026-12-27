import { ContactNumberInput } from "../../../components/ui/ContactNumberInput";
import { CONTACT_NUMBER_MESSAGE, isContactNumber } from "../../../lib/contactNumber";
import { getAppConfig } from "../../../lib/appConfig";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { Button } from "../../../components/ui/Button";
import { FormField } from "../../../components/ui/FormField";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { Select } from "../../../components/ui/Select";
import type { SchoolForm, SchoolYear } from "../schools.types";

type SchoolFormModalProps = {
  open: boolean;
  editingSchool: SchoolYear | null;
  selectedYearName?: string;
  form: SchoolForm;
  setForm: Dispatch<SetStateAction<SchoolForm>>;
  currentStep: 1 | 2 | 3;
  setStep: Dispatch<SetStateAction<1 | 2 | 3>>;
  busy: boolean;
  onClose: () => void;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onNotify: (message: string, type?: "success" | "danger") => void;
};

/** Controlled three-step school form. Data persistence remains in the page. */
export function SchoolFormModal({
  open,
  editingSchool,
  selectedYearName,
  form,
  setForm,
  currentStep,
  setStep,
  busy,
  onClose,
  onCancel,
  onSubmit,
  onNotify,
}: SchoolFormModalProps) {
  return (
    <Modal
      open={open}
      title={editingSchool ? "Edit school" : "Add school"}
      description={
        editingSchool
          ? "Update school information and this year's gown classification."
          : `Add a school to ${selectedYearName || "the selected year"}.`
      }
      onClose={onClose}
      size="lg"
    >
      <form className="schools-form" onSubmit={(event) => void onSubmit(event)}>
        <div
          className="schools-form-progress"
          aria-label={`Step ${currentStep} of 3`}
        >
          {[
            { step: 1 as const, label: "School information" },
            { step: 2 as const, label: "Contact details" },
            { step: 3 as const, label: "Gown and pricing" },
          ].map(({ step: wizardStep, label }) => {
            const stateClass =
              currentStep === wizardStep
                ? " is-active"
                : currentStep > wizardStep
                  ? " is-complete"
                  : "";
            return editingSchool ? (
              <button
                key={wizardStep}
                type="button"
                className={`schools-form-progress__step${stateClass}`}
                aria-current={currentStep === wizardStep ? "step" : undefined}
                onClick={() => setStep(wizardStep)}
              >
                <span>{wizardStep}</span>
                {label}
              </button>
            ) : (
              <div
                key={wizardStep}
                className={`schools-form-progress__step${stateClass}`}
                aria-current={currentStep === wizardStep ? "step" : undefined}
              >
                <span>{wizardStep}</span>
                {label}
              </div>
            );
          })}
        </div>

        {currentStep === 1 && (
          <div key={currentStep} className="schools-form-step">
            <FormField label="School name" htmlFor="school-name">
              <Input
                id="school-name"
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                required
                maxLength={160}
              />
            </FormField>
            <FormField label="School address" htmlFor="school-address">
              <Input
                id="school-address"
                value={form.address}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    address: event.target.value,
                  }))
                }
                placeholder="Complete school address"
                required
              />
            </FormField>
            <FormField label="Graduation level" htmlFor="graduation-level">
              <Select
                id="graduation-level"
                value={form.graduation_level}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    graduation_level: event.target
                      .value as SchoolForm["graduation_level"],
                  }))
                }
                required
              >
                <option value="KINDER">Kinder</option>
                <option value="GRADE_6">Grade 6 – Elementary</option>
                <option value="GRADE_12">Grade 12 – SHS</option>
              </Select>
            </FormField>
          </div>
        )}

        {currentStep === 2 && (
          <div key={currentStep} className="schools-form-step">
            <FormField label="Contact person" htmlFor="school-contact-person">
              <Input
                id="school-contact-person"
                value={form.contact_person}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    contact_person: event.target.value,
                  }))
                }
                required
              />
            </FormField>
            <FormField label="Contact number" htmlFor="school-contact-number">
              <ContactNumberInput
                id="school-contact-number"
                value={form.contact_number}
                onValueChange={(contact_number) =>
                  setForm((current) => ({ ...current, contact_number }))
                }
                required
              />
            </FormField>
          </div>
        )}

        {currentStep === 3 && (
          <div key={currentStep} className="schools-form-step">
            <FormField
              label="Gown classification"
              htmlFor="gown-classification"
            >
              <Select
                id="gown-classification"
                value={form.gown_classification}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    gown_classification: event.target
                      .value as SchoolForm["gown_classification"],
                  }))
                }
                required
              >
                <option value="OLD">Old</option>
                <option value="NEW">New</option>
                <option value="ANY">Any</option>
              </Select>
            </FormField>
            <FormField label="Gown color" htmlFor="school-gown-color">
              <Select
                id="school-gown-color"
                value={form.gown_color}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    gown_color: event.target.value as SchoolForm["gown_color"],
                  }))
                }
                required
              >
                {(["BLACK", "WHITE"] as const)
                  .filter((color) => color === form.gown_color || getAppConfig().business.gown_colors.includes(color))
                  .map((color) => <option key={color} value={color}>{color === "BLACK" ? "Black gown" : "White gown"}</option>)}
              </Select>
            </FormField>
            <FormField
              label="Rental price per student (₱)"
              htmlFor="school-rental-price"
            >
              <Input
                id="school-rental-price"
                type="number"
                min="0"
                step="0.01"
                value={form.rental_price}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    rental_price: event.target.value,
                  }))
                }
                placeholder="Enter rental price"
                required
              />
            </FormField>
          </div>
        )}

        <div className="ui-modal__actions schools-form-actions">
          <Button type="button" variant="outline" onClick={() => onCancel()}>
            Cancel
          </Button>
          {currentStep > 1 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep((step) => (step - 1) as 1 | 2 | 3)}
            >
              Back
            </Button>
          )}
          {currentStep < 3 ? (
            <Button
              type="button"
              onClick={() => {
                const valid =
                  currentStep === 1
                    ? Boolean(
                        form.name.trim() &&
                        form.address.trim() &&
                        form.graduation_level,
                      )
                    : Boolean(
                        form.contact_person.trim() &&
                        isContactNumber(form.contact_number),
                      );
                if (!valid) {
                  onNotify(
                    currentStep === 1
                      ? "Complete the school name, address, and graduation level."
                      : !form.contact_person.trim()
                        ? "Enter the contact person."
                        : CONTACT_NUMBER_MESSAGE,
                    "danger",
                  );
                  return;
                }
                setStep((step) => (step + 1) as 1 | 2 | 3);
              }}
            >
              Continue
            </Button>
          ) : (
            <Button type="submit" disabled={busy}>
              {busy
                ? "Saving..."
                : editingSchool
                  ? "Save Changes"
                  : "Add School"}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
