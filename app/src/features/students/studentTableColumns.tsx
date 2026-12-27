import type { DataTableColumn } from "../../components/ui/DataTable";
import { HoldButton } from "../../components/ui/HoldButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import type { Student } from "./students.types";

type StudentTableColumnOptions = {
  students: Student[];
  page: number;
  pageSize: number;
  canManage: boolean;
  busy: boolean;
  openStudentActionId: string | null;
  onEdit: (student: Student) => void;
  onArchive: (student: Student) => void | Promise<void>;
  onOpenActionMenu: (value: string | null | ((current: string | null) => string | null)) => void;
};

/** Builds the student directory columns while keeping row actions outside the page component. */
export function createStudentTableColumns({
  students,
  page,
  pageSize,
  canManage,
  busy,
  openStudentActionId,
  onEdit,
  onArchive,
  onOpenActionMenu,
}: StudentTableColumnOptions): DataTableColumn<Student>[] {
  return [
    {
      key: "name",
      header: "Student Name",
      render: (student) => {
        const rowIndex = students.findIndex((row) => row.id === student.id);
        const displayNumber = Math.max(1, (page - 1) * pageSize + rowIndex + 1);
        return (
          <strong>
            <span className="students-number">{displayNumber}.</span>{" "}
            {student.full_name}
          </strong>
        );
      },
    },
    {
      key: "size",
      header: "Gown Size",
      render: (student) => <StatusBadge status="info">{student.gown_size}</StatusBadge>,
    },
    {
      key: "actions",
      header: "Actions",
      render: (student) => (
        <div className="students-row-actions">
          <div className="students-row-actions-desktop" aria-label={`Actions for ${student.full_name}`}>
            {!student.archived_at && (
              <button type="button" className="students-inline-action" disabled={!canManage} onClick={() => onEdit(student)}>
                Edit
              </button>
            )}
            {student.archived_at ? (
              <button type="button" className="students-inline-action" disabled={!canManage || busy} onClick={() => void onArchive(student)}>
                Restore
              </button>
            ) : (
              <HoldButton
                appearance="inline"
                className="students-inline-action is-danger"
                label="Hold to archive"
                busyLabel="Archiving…"
                disabled={!canManage || busy}
                onComplete={() => void onArchive(student)}
              />
            )}
          </div>
          <div className="students-row-menu-wrap students-row-actions-mobile">
            <button
              type="button"
              className="students-row-menu-trigger"
              aria-label={`More actions for ${student.full_name}`}
              aria-haspopup="menu"
              aria-expanded={openStudentActionId === student.id}
              onClick={() => onOpenActionMenu((current) => current === student.id ? null : student.id)}
            >
              ⋯
            </button>
            {openStudentActionId === student.id && (
              <div className="students-row-menu" role="menu">
                {!student.archived_at && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!canManage}
                    onClick={() => { onOpenActionMenu(null); onEdit(student); }}
                  >
                    Edit student
                  </button>
                )}
                {student.archived_at ? (
                  <button type="button" role="menuitem" disabled={!canManage || busy} onClick={() => { onOpenActionMenu(null); void onArchive(student); }}>
                    Restore student
                  </button>
                ) : (
                  <HoldButton
                    appearance="inline"
                    role="menuitem"
                    className="is-danger"
                    label="Hold to archive student"
                    busyLabel="Archiving…"
                    disabled={!canManage || busy}
                    onComplete={() => { onOpenActionMenu(null); void onArchive(student); }}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      ),
    },
  ];
}
