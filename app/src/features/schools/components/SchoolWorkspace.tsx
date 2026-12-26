import { PageSkeleton } from "../../../components/ui/PageSkeleton";
import { lazy, Suspense, type FormEvent } from "react";
import { Button } from "../../../components/ui/Button";
import { FormField } from "../../../components/ui/FormField";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import type { SchoolSection, SchoolYear } from "../schools.types";

const StudentsPage = lazy(() => import("../../students/StudentsPage"));

type SchoolWorkspaceProps = {
  school: SchoolYear;
  selectedYearName?: string;
  section: SchoolSection | null;
  sections: SchoolSection[];
  loading: boolean;
  showArchived: boolean;
  onShowArchivedChange: (value: boolean) => void;
  canManage: boolean;
  busy: boolean;
  sectionModalOpen: boolean;
  editingSection: SchoolSection | null;
  sectionName: string;
  onSectionNameChange: (value: string) => void;
  onAddSection: () => void;
  onEditSection: (section?: SchoolSection) => void;
  onSaveSection: (event: FormEvent<HTMLFormElement>) => void;
  onCloseSectionModal: () => void;
  onArchiveSection: (section: SchoolSection) => void;
  onSchoolInfo: () => void;
  onBackToSchools: () => void;
  onBackToSchool: () => void;
  onOpenSection: (section: SchoolSection) => void;
};

/** Presentational school workspace. Data loading and mutations remain in the page container. */
export function SchoolWorkspace({
  school,
  selectedYearName,
  section,
  sections,
  loading,
  showArchived,
  onShowArchivedChange,
  canManage,
  busy,
  sectionModalOpen,
  editingSection,
  sectionName,
  onSectionNameChange,
  onAddSection,
  onEditSection,
  onSaveSection,
  onCloseSectionModal,
  onArchiveSection,
  onSchoolInfo,
  onBackToSchools,
  onBackToSchool,
  onOpenSection,
}: SchoolWorkspaceProps) {
  if (section) {
    return (
      <section className="scag-school-workspace motion-enter" aria-label="School workspace">
        <div className="scag-section-workspace motion-enter">
          <Suspense fallback={<div className="loading-screen" role="status">Opening section workspace…</div>}>
            <StudentsPage
              embedded
              initialSchoolYearId={school.id}
              initialSectionId={section.id}
              onBack={onBackToSchool}
            />
          </Suspense>
        </div>
      </section>
    );
  }

  return (
    <section className="scag-school-workspace motion-enter" aria-label="School workspace">
      <div className="scag-workspace-breadcrumb">
        <button type="button" onClick={onBackToSchools}>← Schools</button>
        <span>/</span>
        <strong>{school.school.name}</strong>
      </div>
      <header className="scag-school-workspace__heading">
        <div>
          <p className="eyebrow">
            {selectedYearName ?? "Academic year"} · {school.graduation_level === "GRADE_6" ? "Grade 6" : school.graduation_level === "GRADE_12" ? "Grade 12" : "Kinder"}
          </p>
          <h2>{school.school.name}</h2>
          <p>Select a section to open its student roster, labels, and OCR tools.</p>
        </div>
        <div className="scag-school-workspace__actions">
          <label className="schools-archive-toggle">
            <input type="checkbox" checked={showArchived} onChange={(event) => onShowArchivedChange(event.target.checked)} />
            Show archived
          </label>
          <div className="scag-school-workspace__primary-actions">
            <Button disabled={!canManage || busy || Boolean(school.archived_at || school.school.archived_at)} onClick={onAddSection}>+ Add Section</Button>
            <Button type="button" variant="outline" onClick={onSchoolInfo}>ⓘ School Info</Button>
          </div>
        </div>
      </header>

      {loading ? (
        <PageSkeleton bare variant="menu" label="Loading sections" />
      ) : (
        <ul className="section-list">
          {sections.filter((item) => showArchived || !item.archived_at).map((item) => (
            <li className={`section-card${item.archived_at ? " is-archived" : ""}`} key={item.id}>
              <button type="button" className="section-card__open" disabled={Boolean(item.archived_at)} onClick={() => onOpenSection(item)}>
                <span className="section-card__icon" aria-hidden="true">▤</span>
                <span className="section-card__text">
                  <strong>{item.name}</strong>
                  <small>{item.archived_at ? "Archived" : "View students"}</small>
                </span>
              </button>
              {canManage && (
                <div className="section-card__actions">
                  <button type="button" title="Edit section" aria-label={`Edit ${item.name}`} disabled={busy || Boolean(item.archived_at)} onClick={() => onEditSection(item)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" /></svg>
                  </button>
                  <button type="button" className={item.archived_at ? undefined : "is-danger"} title={item.archived_at ? "Restore section" : "Archive section"} aria-label={`${item.archived_at ? "Restore" : "Archive"} ${item.name}`} disabled={busy} onClick={() => onArchiveSection(item)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">{item.archived_at ? <path d="M5 9h9a5 5 0 0 1 0 10H9M8 5 4 9l4 4" /> : <path d="M4 5h16v4H4zM6 9v10h12V9M10 13h4" />}</svg>
                  </button>
                </div>
              )}
            </li>
          ))}
          {!sections.some((item) => showArchived || !item.archived_at) && (
            <li className="scag-mobile-school-empty">No sections have been added for this school yet.</li>
          )}
        </ul>
      )}

      <Modal
        open={sectionModalOpen}
        title={editingSection ? "Edit section" : "Add section"}
        description={`Manage sections for ${school.school.name}.`}
        onClose={onCloseSectionModal}
      >
        <form className="schools-form" onSubmit={onSaveSection}>
          <FormField label="Section name" htmlFor="workspace-section-name">
            <Input
              id="workspace-section-name"
              value={sectionName}
              onChange={(event) => onSectionNameChange(event.target.value)}
              placeholder="e.g. Grade 6 - St. Matthew"
              required
            />
          </FormField>
          <div className="ui-modal__actions">
            <Button type="button" variant="outline" onClick={onCloseSectionModal}>Cancel</Button>
            <Button type="submit" disabled={busy || !sectionName.trim()}>{busy ? "Saving…" : "Save Section"}</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
