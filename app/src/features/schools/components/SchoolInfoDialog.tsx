import { Button } from "../../../components/ui/Button";
import { Modal } from "../../../components/ui/Modal";
import type { SchoolYear } from "../schools.types";

type SchoolInfoDialogProps = {
  school: SchoolYear | null;
  canManage: boolean;
  busy: boolean;
  onClose: () => void;
  onEdit: (school: SchoolYear) => void;
  onArchive: (school: SchoolYear) => void;
};

/** Compact school information dialog with parent-owned actions. */
export function SchoolInfoDialog({ school, canManage, busy, onClose, onEdit, onArchive }: SchoolInfoDialogProps) {
  return (
    <Modal
      open={Boolean(school)}
      title="School Information"
      description={school?.school.name ?? ""}
      onClose={onClose}
      size="md"
    >
      {school && (
        <div className="scag-school-info-modal">
          <div className="scag-school-info-modal__grid">
            <div><span>Contact person</span><strong>{school.school.contact_person || "Not provided"}</strong></div>
            <div><span>Contact number</span><strong>{school.school.contact_number || "Not provided"}</strong></div>
            <div><span>Gown</span><strong>{school.gown_classification} · {school.gown_color}</strong></div>
            <div>
              <span>Rental price</span>
              <strong>{school.rental_price == null
                ? "Not set"
                : `₱${Number(school.rental_price).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</strong>
            </div>
          </div>
          <div className="scag-school-info-modal__actions">
            <Button
              variant="outline"
              disabled={!canManage || busy || Boolean(school.archived_at || school.school.archived_at)}
              onClick={() => onEdit(school)}
            >Edit School</Button>
            <Button
              variant={school.school.archived_at ? "outline" : "danger"}
              disabled={!canManage || busy}
              onClick={() => onArchive(school)}
            >{school.school.archived_at ? "Restore" : "Archive"}</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
