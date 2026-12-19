import { useMemo, useState } from "react";
import {
  evaluateReviewRows,
  parseAndValidateGownSize,
  summarizeReviewRows,
  type ExistingStudentRecord,
  type OcrExtractedRow,
  type ReviewRowStatus,
  type ReviewStudentRow,
} from "./ocrImport";
import { useNotifications } from "../../components/ui/ToastProvider";

type FilterMode = "all" | ReviewRowStatus;

interface MobileOcrReviewScreenProps {
  schoolName: string;
  sectionName: string;
  initialRows: OcrExtractedRow[];
  existingStudents: ExistingStudentRecord[];
  onCancel: () => void;
  onConfirmImport: (
    rowsToInsert: Array<{
      studentName: string;
      studentNumber: string | null;
      gownSize: number;
    }>
  ) => Promise<void>;
}

export function MobileOcrReviewScreen({
  schoolName,
  sectionName,
  initialRows,
  existingStudents,
  onCancel,
  onConfirmImport,
}: MobileOcrReviewScreenProps) {
  const { notify } = useNotifications();
  const [rows, setRows] = useState<OcrExtractedRow[]>(initialRows);
  const [selectionOverrides, setSelectionOverrides] = useState<Map<string, boolean>>(
    () => new Map()
  );
  const [filter, setFilter] = useState<FilterMode>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const evaluatedRows = useMemo(
    () => evaluateReviewRows(rows, existingStudents, selectionOverrides),
    [rows, existingStudents, selectionOverrides]
  );

  const summary = useMemo(() => summarizeReviewRows(evaluatedRows), [evaluatedRows]);

  const visibleRows = useMemo(() => {
    if (filter === "all") return evaluatedRows;
    return evaluatedRows.filter((row) => row.status === filter);
  }, [evaluatedRows, filter]);

  const updateRowField = (
    tempId: string,
    field: "studentName" | "studentNumber" | "gownSize",
    value: string
  ) => {
    setRows((current) =>
      current.map((row) =>
        row.tempId === tempId ? { ...row, [field]: value } : row
      )
    );
  };

  const toggleInclude = (row: ReviewStudentRow) => {
    if (row.validationErrors.length > 0) {
      notify("Fix validation errors before including this row.", { type: "danger" });
      return;
    }
    setSelectionOverrides((current) => {
      const next = new Map(current);
      next.set(row.tempId, !row.included);
      return next;
    });
  };

  const removeRow = (tempId: string) => {
    setRows((current) => current.filter((row) => row.tempId !== tempId));
    setSelectionOverrides((current) => {
      const next = new Map(current);
      next.delete(tempId);
      return next;
    });
    if (editingId === tempId) setEditingId(null);
    notify("Row removed from import batch.", { type: "info" });
  };

  const handleConfirm = async () => {
    const validSelected = evaluatedRows.filter(
      (row) => row.included && row.validationErrors.length === 0
    );

    if (validSelected.length === 0) {
      notify("No valid rows selected for import.", { type: "danger" });
      return;
    }

    const payload = validSelected.map((row) => {
      const parsed = parseAndValidateGownSize(row.gownSize);
      return {
        studentName: (row.studentName ?? "").trim(),
        studentNumber: (row.studentNumber ?? "").trim() || null,
        gownSize: parsed.value as number,
      };
    });

    setSubmitting(true);
    try {
      await onConfirmImport(payload);
      notify(`Imported ${payload.length} student record(s).`, { type: "success" });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to import students.";
      notify(message, { type: "danger" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingBottom: 88 }}>
      <header className="scag-mobile-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Review Import</h2>
            <div style={{ fontSize: "0.82rem", opacity: 0.75 }}>
              {schoolName} · {sectionName}
            </div>
          </div>
          <button
            type="button"
            className="scag-mobile-chip-btn"
            onClick={onCancel}
            disabled={submitting}
          >
            Back
          </button>
        </div>

        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            marginTop: 12,
          }}
        >
          <FilterChip
            active={filter === "all"}
            label={`All (${summary.total})`}
            onClick={() => setFilter("all")}
          />
          <FilterChip
            active={filter === "ready"}
            label={`Ready (${summary.ready})`}
            onClick={() => setFilter("ready")}
          />
          <FilterChip
            active={filter === "warning"}
            label={`Warnings (${summary.warnings})`}
            onClick={() => setFilter("warning")}
          />
          <FilterChip
            active={filter === "error"}
            label={`Errors (${summary.errors})`}
            onClick={() => setFilter("error")}
          />
        </div>
      </header>

      {visibleRows.length === 0 ? (
        <div className="scag-mobile-card" style={{ textAlign: "center", opacity: 0.75 }}>
          No rows match this filter.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {visibleRows.map((row, index) => {
            const isEditing = editingId === row.tempId;
            const borderColor =
              row.status === "error"
                ? "#fca5a5"
                : row.status === "warning"
                  ? "#fcd34d"
                  : "var(--border-subtle, #e5e7eb)";

            return (
              <div
                key={row.tempId}
                className="scag-mobile-card"
                style={{ borderColor, display: "flex", flexDirection: "column", gap: 8 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={row.included && row.validationErrors.length === 0}
                      disabled={row.validationErrors.length > 0 || submitting}
                      onChange={() => toggleInclude(row)}
                      style={{ width: 20, height: 20 }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "0.95rem" }}>
                        #{index + 1} {row.studentName?.trim() || "(Missing name)"}
                      </div>
                      <div style={{ fontSize: "0.8rem", opacity: 0.75 }}>
                        ID: {row.studentNumber?.trim() || "—"} · Gown Size:{" "}
                        {row.gownSize?.trim() || "—"}
                      </div>
                    </div>
                  </label>
                  <StatusPill status={row.status} />
                </div>

                {(row.validationErrors.length > 0 || row.duplicateReasons.length > 0) && (
                  <div style={{ fontSize: "0.8rem", display: "flex", flexDirection: "column", gap: 4 }}>
                    {row.validationErrors.map((err, i) => (
                      <div key={`err-${i}`} style={{ color: "#b91c1c" }}>
                        ✗ {err}
                      </div>
                    ))}
                    {row.duplicateReasons.map((dup, i) => (
                      <div key={`dup-${i}`} style={{ color: "#b45309" }}>
                        ⚠ {dup}
                      </div>
                    ))}
                  </div>
                )}

                {isEditing && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr",
                      gap: 8,
                      paddingTop: 8,
                      borderTop: "1px solid var(--border-subtle, #e5e7eb)",
                    }}
                  >
                    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.8rem" }}>
                      Student Name
                      <input
                        type="text"
                        value={row.studentName ?? ""}
                        onChange={(e) => updateRowField(row.tempId, "studentName", e.target.value)}
                        style={inputStyle}
                      />
                    </label>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.8rem" }}>
                        Student No.
                        <input
                          type="text"
                          value={row.studentNumber ?? ""}
                          onChange={(e) =>
                            updateRowField(row.tempId, "studentNumber", e.target.value)
                          }
                          style={inputStyle}
                        />
                      </label>
                      <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: "0.8rem" }}>
                        Gown Size (20–60)
                        <input
                          type="number"
                          min={20}
                          max={60}
                          step={1}
                          value={row.gownSize ?? ""}
                          onChange={(e) => updateRowField(row.tempId, "gownSize", e.target.value)}
                          style={inputStyle}
                        />
                      </label>
                    </div>
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="scag-mobile-chip-btn"
                    onClick={() => setEditingId(isEditing ? null : row.tempId)}
                    disabled={submitting}
                  >
                    {isEditing ? "Done" : "Edit"}
                  </button>
                  <button
                    type="button"
                    className="scag-mobile-chip-btn"
                    onClick={() => removeRow(row.tempId)}
                    disabled={submitting}
                    style={{ color: "#b91c1c", borderColor: "#fecaca" }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 45,
          padding: "12px 16px calc(12px + env(safe-area-inset-bottom, 0px))",
          backgroundColor: "var(--surface-bg, #ffffff)",
          borderTop: "1px solid var(--border-subtle, #e5e7eb)",
        }}
      >
        <button
          type="button"
          className="scag-mobile-chip-btn is-primary"
          disabled={submitting || summary.selectedForImport === 0}
          onClick={() => {
            void handleConfirm();
          }}
          style={{ width: "100%", minHeight: 48, borderRadius: 12 }}
        >
          {submitting
            ? "Importing..."
            : `Confirm Import (${summary.selectedForImport} row${
                summary.selectedForImport === 1 ? "" : "s"
              })`}
        </button>
      </div>
    </div>
  );
}

const inputStyle = {
  minHeight: 42,
  padding: "8px 10px",
  borderRadius: 8,
  border: "1px solid var(--border-subtle, #d1d5db)",
  fontSize: "0.95rem",
};

function FilterChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={active ? "scag-mobile-chip-btn is-primary" : "scag-mobile-chip-btn"}
      style={{ minHeight: 36, fontSize: "0.8rem", padding: "0 12px" }}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function StatusPill({ status }: { status: ReviewRowStatus }) {
  const styles =
    status === "error"
      ? { background: "#fef2f2", color: "#b91c1c", label: "Error" }
      : status === "warning"
        ? { background: "#fffbeb", color: "#b45309", label: "Check" }
        : { background: "#f0fdf4", color: "#15803d", label: "Ready" };

  return (
    <span
      style={{
        fontSize: "0.72rem",
        fontWeight: 700,
        padding: "4px 8px",
        borderRadius: 999,
        backgroundColor: styles.background,
        color: styles.color,
        whiteSpace: "nowrap",
      }}
    >
      {styles.label}
    </span>
  );
}