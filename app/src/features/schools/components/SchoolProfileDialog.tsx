import { Button } from "../../../components/ui/Button";
import { Modal } from "../../../components/ui/Modal";
import type { SchoolSection, SchoolYear } from "../schools.types";

type SchoolProfileDialogProps = {
  school: SchoolYear | null;
  selectedYearName?: string;
  profileTab: "overview" | "sections";
  onProfileTabChange: (tab: "overview" | "sections") => void;
  sections: SchoolSection[];
  loading: boolean;
  canManage: boolean;
  busy: boolean;
  onManageSections: (school: SchoolYear) => void;
  onClose: () => void;
};

/** Read-only school profile and section summary. */
export function SchoolProfileDialog({
  school,
  selectedYearName,
  profileTab,
  onProfileTabChange,
  sections,
  loading,
  canManage,
  busy,
  onManageSections,
  onClose,
}: SchoolProfileDialogProps) {
  const activeSections = sections.filter((section) => !section.archived_at);

  return (
    <Modal
      open={Boolean(school)}
      title={school?.school.name ?? "School profile"}
      description={school
        ? `${selectedYearName ?? "Academic year"} · ${school.graduation_level === "GRADE_6" ? "Grade 6 · Elementary" : school.graduation_level === "GRADE_12" ? "Grade 12 · SHS" : "Kinder"}`
        : undefined}
      onClose={onClose}
      size="lg"
    >
      {school && (
        <div className="scag-school-profile">
          <nav className="scag-school-profile__tabs" aria-label="School profile sections">
            {(["overview", "sections"] as const).map((item) => (
              <button
                key={item}
                type="button"
                className={profileTab === item ? "is-active" : ""}
                onClick={() => onProfileTabChange(item)}
              >
                {item[0].toUpperCase() + item.slice(1)}
              </button>
            ))}
          </nav>
          {loading ? (
            <div className="scag-mobile-school-empty" role="status">Loading school information…</div>
          ) : (
            <>
              {profileTab === "overview" && (
                <div className="scag-school-profile__overview">
                  <div><span>Address</span><strong>{school.school.address || "Not provided"}</strong></div>
                  <div><span>Contact person</span><strong>{school.school.contact_person || "Not provided"}</strong></div>
                  <div><span>Contact number</span><strong>{school.school.contact_number || "Not provided"}</strong></div>
                  <div><span>Gown classification</span><strong>{school.gown_classification} · {school.gown_color}</strong></div>
                  <div>
                    <span>Rental price per student</span>
                    <strong>{school.rental_price == null
                      ? "Not set"
                      : `₱${Number(school.rental_price).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</strong>
                  </div>
                  <div><span>Sections</span><strong>{activeSections.length}</strong></div>
                </div>
              )}
              {profileTab === "sections" && (
                <div className="scag-school-profile__list">
                  <div className="scag-school-profile__list-heading">
                    <strong>Sections</strong>
                    <Button
                      disabled={!canManage || busy || Boolean(school.archived_at || school.school.archived_at)}
                      onClick={() => onManageSections(school)}
                    >Manage sections</Button>
                  </div>
                  {activeSections.length ? activeSections.map((section) => (
                    <div className="scag-school-profile__row" key={section.id}>
                      <strong>{section.name}</strong>
                      <span>Student roster, labels, and OCR are managed inside this section in the Students workspace.</span>
                    </div>
                  )) : (
                    <p className="scag-mobile-school-empty">No active sections have been added.</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
