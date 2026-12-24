import type { ChangeEvent, Dispatch, FormEvent, SetStateAction } from "react";
import { Button } from "../../../components/ui/Button";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { FormField } from "../../../components/ui/FormField";
import { Input } from "../../../components/ui/Input";
import { Modal } from "../../../components/ui/Modal";
import { validateStudentImportRows } from "../studentImport";
import type { BatchStudentRow, ImportRow, Section, Student } from "../students.types";

type ImportSource = "EXCEL" | "IMAGE";

type StudentDialogsProps = {
  sectionModal: boolean;
  setSectionModal: (open: boolean) => void;
  editingSection: Section | null;
  sectionName: string;
  setSectionName: (value: string) => void;
  saveSection: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  sectionToArchive: Section | null;
  setSectionToArchive: (section: Section | null) => void;
  confirmArchiveSection: () => void | Promise<void>;
  studentModal: boolean;
  setStudentModal: (open: boolean) => void;
  editingStudent: Student | null;
  studentName: string;
  setStudentName: (value: string) => void;
  gownSize: string;
  setGownSize: (value: string) => void;
  saveStudent: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  batchOpen: boolean;
  setBatchOpen: (open: boolean) => void;
  batchRows: BatchStudentRow[];
  setBatchRows: Dispatch<SetStateAction<BatchStudentRow[]>>;
  selectedSectionName: string | null;
  saveBatchStudents: () => void | Promise<void>;
  importOpen: boolean;
  setImportOpen: (open: boolean) => void;
  importSource: ImportSource;
  setImportSource: (source: ImportSource) => void;
  previewRows: ImportRow[];
  setPreviewRows: Dispatch<SetStateAction<ImportRow[]>>;
  importFileName: string;
  setImportFileName: (name: string) => void;
  existingStudentNames: Set<string>;
  chooseImportFile: (event: ChangeEvent<HTMLInputElement>) => void | Promise<void>;
  downloadTemplate: () => void | Promise<void>;
  confirmImport: () => void | Promise<void>;
  busy: boolean;
  canManage: boolean;
  onOpenCamera: () => void;
};

export function StudentDialogs({
  sectionModal, setSectionModal, editingSection, sectionName, setSectionName,
  saveSection, sectionToArchive, setSectionToArchive, confirmArchiveSection,
  studentModal, setStudentModal, editingStudent, studentName, setStudentName,
  gownSize, setGownSize, saveStudent, batchOpen, setBatchOpen, batchRows,
  setBatchRows, selectedSectionName, saveBatchStudents, importOpen, setImportOpen,
  importSource, setImportSource, previewRows, setPreviewRows, importFileName,
  setImportFileName, existingStudentNames, chooseImportFile, downloadTemplate,
  confirmImport, busy, canManage, onOpenCamera,
}: StudentDialogsProps) {
  return (
    <>
      <Modal
        open={sectionModal}
        title={editingSection ? "Edit section" : "Add section"}
        description="Manage sections for the selected school and academic year."
        onClose={() => setSectionModal(false)}
      >
        <form
          className="students-form"
          onSubmit={(event) => void saveSection(event)}
        >
          <FormField label="Section name" htmlFor="student-section-name">
            <Input
              id="student-section-name"
              value={sectionName}
              onChange={(event) => setSectionName(event.target.value)}
              placeholder="e.g. Grade 6 - St. Matthew"
              maxLength={120}
              required
            />
          </FormField>
          <div className="ui-modal__actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSectionModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy
                ? "Saving…"
                : editingSection
                  ? "Save Changes"
                  : "Add Section"}
            </Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(sectionToArchive)}
        title={
          sectionToArchive?.archived_at
            ? "Restore section?"
            : "Archive section?"
        }
        message={`${sectionToArchive?.archived_at ? "Restore" : "Archive"} ${sectionToArchive?.name ?? "this section"}? Student records will be preserved.`}
        confirmLabel={sectionToArchive?.archived_at ? "Restore" : "Archive"}
        variant={sectionToArchive?.archived_at ? "primary" : "danger"}
        loading={busy}
        onCancel={() => !busy && setSectionToArchive(null)}
        onConfirm={() => void confirmArchiveSection()}
      />

      <Modal
        open={studentModal}
        title={editingStudent ? "Edit student" : "Add student"}
        description="Enter the student's name and assigned gown size."
        onClose={() => setStudentModal(false)}
      >
        <form
          className="students-form"
          onSubmit={(event) => void saveStudent(event)}
        >
          <FormField label="Student full name" htmlFor="student-full-name">
            <Input
              id="student-full-name"
              value={studentName}
              onChange={(event) => setStudentName(event.target.value)}
              required
              maxLength={180}
            />
          </FormField>
          <FormField
            label="Gown size"
            htmlFor="student-gown-size"
            hint="Enter a whole-number gown size from 10 to 70."
          >
            <Input
              id="student-gown-size"
              type="number"
              min="10"
              max="70"
              step="1"
              value={gownSize}
              onChange={(event) => setGownSize(event.target.value)}
              required
            />
          </FormField>
          <div className="ui-modal__actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStudentModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !canManage}>
              {busy
                ? "Saving..."
                : editingStudent
                  ? "Save Changes"
                  : "Add Student"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={batchOpen}
        title="Encode Students"
        description={`Add students to ${selectedSectionName ?? "this section"}. Enter several records at once, then save the roster.`}
        onClose={() => !busy && setBatchOpen(false)}
        size="lg"
      >
        <div className="students-batch-editor">
          <div className="students-batch-head">
            <span>#</span>
            <span>Student full name</span>
            <span>Gown size</span>
            <span></span>
          </div>
          {batchRows.map((row, index) => (
            <div className="students-batch-row" key={row.id}>
              <span className="students-batch-number">{index + 1}</span>
              <Input
                aria-label={`Student ${index + 1} full name`}
                placeholder="Full name"
                value={row.full_name}
                onChange={(event) =>
                  setBatchRows((current) =>
                    current.map((item) =>
                      item.id === row.id
                        ? { ...item, full_name: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <Input
                aria-label={`Student ${index + 1} gown size`}
                type="number"
                min="10"
                max="70"
                step="1"
                placeholder="10–70"
                value={row.gown_size}
                onChange={(event) =>
                  setBatchRows((current) =>
                    current.map((item) =>
                      item.id === row.id
                        ? { ...item, gown_size: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <button
                type="button"
                className="students-row-remove"
                aria-label="Remove row"
                onClick={() =>
                  setBatchRows((current) =>
                    current.filter((item) => item.id !== row.id),
                  )
                }
              >
                ×
              </button>
            </div>
          ))}
          <div className="students-batch-footer">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setBatchRows((current) => [
                  ...current,
                  {
                    id: Date.now() + Math.random(),
                    full_name: "",
                    gown_size: "",
                  },
                ])
              }
            >
              + Add Row
            </Button>
            <span>{batchRows.length} rows</span>
          </div>
          <div className="ui-modal__actions">
            <Button
              type="button"
              variant="outline"
              onClick={() => setBatchOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || !canManage}
              onClick={() => void saveBatchStudents()}
            >
              {busy ? "Saving..." : "Save student roster"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        title={
          importSource === "IMAGE"
            ? "Scan student roster"
            : "Import students from Excel"
        }
        description={
          importSource === "IMAGE"
            ? "Upload a clear picture of a printed or handwritten roster. OCR extracts text for review; it does not infer unreadable sizes."
            : "Upload an .xlsx, .xls, or .csv roster with Student Name and numeric Gown Size columns."
        }
        onClose={() => {
          if (!busy) {
            setImportOpen(false);
            setPreviewRows([]);
          }
        }}
        size="lg"
      >
        <div className="students-import">
          <div className="students-import-source">
            <button
              className={importSource === "EXCEL" ? "active" : ""}
              onClick={() => {
                setImportSource("EXCEL");
                setPreviewRows([]);
              }}
            >
              Excel / CSV
            </button>
            <button
              className={importSource === "IMAGE" ? "active" : ""}
              onClick={() => {
                setImportSource("IMAGE");
                setPreviewRows([]);
              }}
            >
              Roster Image
            </button>
          </div>
          {importSource === "EXCEL" && (
            <div className="students-import-template">
              <Button
                type="button"
                variant="outline"
                onClick={() => void downloadTemplate()}
              >
                Download Excel Template
              </Button>
            </div>
          )}
          {importSource === "IMAGE" ? (
            <div className="students-image-import-actions">
              <button type="button" className="students-upload-zone" onClick={() => onOpenCamera()} disabled={busy}>
                <span>{busy ? "Processing roster..." : "Take a photo"}</span>
              </button>
              <label className="students-upload-zone students-native-picker">
                <span>Choose from files / photos</span>
                <input className="students-native-picker__input" type="file" accept="image/*" onChange={(event) => void chooseImportFile(event)} disabled={busy} />
              </label>
            </div>
          ) : (
            <label className="students-upload-zone students-native-picker">
              <span>{busy ? "Processing roster..." : "Choose Excel or CSV file"}</span>
              <input className="students-native-picker__input" type="file" accept=".xlsx,.xls,.csv" onChange={(event) => void chooseImportFile(event)} disabled={busy} />
            </label>
          )}
          {importFileName && (
            <p className="students-file-name">
              Preview from: {importFileName} <span>(source is not saved)</span>
            </p>
          )}
          {previewRows.length > 0 && (
            <>
              <div className="students-import-counts">
                <span>
                  {previewRows.filter((row) => !row.errors.length).length} valid
                </span>
                <span>
                  {previewRows.filter((row) => row.errors.length).length} need
                  correction
                </span>
              </div>
              <div className="students-preview-table">
                <table>
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Student Name</th>
                      <th>Gown Size</th>
                      <th>Validation</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.map((row, index) => (
                      <tr key={`${row.row_number}-${index}`}>
                        <td>{row.row_number}</td>
                        <td>
                          <input
                            aria-label={`Student name for imported row ${row.row_number}`}
                            value={row.full_name}
                            onChange={(event) =>
                              setPreviewRows((current) =>
                                validateStudentImportRows(
                                  current.map((item, i) =>
                                    i === index
                                      ? {
                                          ...item,
                                          full_name: event.target.value,
                                          errors: [],
                                        }
                                      : item,
                                  ),
                                  existingStudentNames,
                                ),
                              )
                            }
                          />
                        </td>
                        <td>
                          <input
                            aria-label={`Gown size for imported row ${row.row_number}`}
                            inputMode="numeric"
                            value={row.gown_size}
                            onChange={(event) =>
                              setPreviewRows((current) =>
                                validateStudentImportRows(
                                  current.map((item, i) =>
                                    i === index
                                      ? {
                                          ...item,
                                          gown_size: event.target.value,
                                          errors: [],
                                        }
                                      : item,
                                  ),
                                  existingStudentNames,
                                ),
                              )
                            }
                          />
                        </td>
                        <td>
                          {row.errors.length ? (
                            <span className="students-invalid">
                              {row.errors.join("; ")}
                            </span>
                          ) : (
                            <span className="students-valid">Ready</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewRows((current) =>
                                current.filter((_, i) => i !== index),
                              )
                            }
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="ui-modal__actions">
                <Button
                  variant="outline"
                  onClick={() => {
                    setPreviewRows([]);
                    setImportFileName("");
                  }}
                >
                  Discard Preview
                </Button>
                <Button
                  disabled={
                    busy ||
                    !canManage ||
                    !previewRows.some((row) => !row.errors.length)
                  }
                  onClick={() => void confirmImport()}
                >
                  {busy
                    ? "Importing..."
                    : `Import ${previewRows.filter((row) => !row.errors.length).length} Valid Students`}
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
