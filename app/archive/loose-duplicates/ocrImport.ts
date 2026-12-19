export interface OcrExtractedRow {
  tempId: string;
  pageIndex: number;
  studentName: string | null;
  studentNumber: string | null;
  gownSize: string | null;
  confidence: {
    studentName: number;
    studentNumber: number;
    gownSize: number;
  };
  rawText: string;
}

export interface StudentListOcrProvider {
  extractRows(
    images: Blob[],
    onProgress?: (progress: { currentPage: number; totalPages: number; stage: "starting" | "reading" | "complete" }) => void,
  ): Promise<{ rows: OcrExtractedRow[]; warnings: string[] }>;
}

export type ReviewRowStatus = "ready" | "warning" | "error";

export interface ReviewStudentRow extends OcrExtractedRow {
  included: boolean;
  duplicateReasons: string[];
  validationErrors: string[];
  status: ReviewRowStatus;
}

export interface ExistingStudentRecord {
  id: string;
  student_number?: string | null;
  full_name?: string | null;
  section_id?: string | null;
}

export function parseAndValidateGownSize(raw: string | null): {
  value: number | null;
  error: string | null;
} {
  if (raw === null || raw.trim() === "") {
    return { value: null, error: "Gown size is required (20–60)." };
  }
  const normalized = raw.trim();
  if (!/^\d+$/.test(normalized)) {
    return { value: null, error: "Gown size must be a whole number (20–60)." };
  }
  const parsed = Number(normalized);
  if (parsed < 20 || parsed > 60) {
    return { value: null, error: "Gown size must be between 20 and 60." };
  }
  return { value: parsed, error: null };
}

function normalizeName(name: string | null): string {
  return (name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function evaluateReviewRows(
  rows: OcrExtractedRow[],
  existingStudents: ExistingStudentRecord[],
  existingSelections?: Map<string, boolean>,
): ReviewStudentRow[] {
  const seenNumbers = new Map<string, string>();
  const seenNames = new Map<string, string>();

  return rows.map((row) => {
    const errors: string[] = [];
    const duplicates: string[] = [];

    const name = (row.studentName ?? "").trim();
    const studentNumber = (row.studentNumber ?? "").trim();
    const normName = normalizeName(name);

    if (!name) {
      errors.push("Student name is missing.");
    }
    const sizeCheck = parseAndValidateGownSize(row.gownSize);
    if (sizeCheck.error) {
      errors.push(sizeCheck.error);
    }

    if (studentNumber) {
      const existingByNum = existingStudents.find(
        (s) => (s.student_number ?? "").trim().toLowerCase() === studentNumber.toLowerCase(),
      );
      if (existingByNum) {
        duplicates.push(`Matches existing student number (${studentNumber}).`);
      }
      const prevTempId = seenNumbers.get(studentNumber.toLowerCase());
      if (prevTempId && prevTempId !== row.tempId) {
        duplicates.push(`Duplicate student number in this import batch (${studentNumber}).`);
      } else {
        seenNumbers.set(studentNumber.toLowerCase(), row.tempId);
      }
    }

    if (normName) {
      const existingByName = existingStudents.find(
        (s) => normalizeName(s.full_name ?? null) === normName,
      );
      if (existingByName) {
        duplicates.push("Similar name already exists in this school/year.");
      }
      const prevNameId = seenNames.get(normName);
      if (prevNameId && prevNameId !== row.tempId) {
        duplicates.push("Duplicate name in this import batch.");
      } else {
        seenNames.set(normName, row.tempId);
      }
    }

    const lowConfidence =
      row.confidence.studentName < 0.75 ||
      (studentNumber !== "" && row.confidence.studentNumber < 0.75) ||
      row.confidence.gownSize < 0.75;

    let status: ReviewRowStatus = "ready";
    if (errors.length > 0) {
      status = "error";
    } else if (duplicates.length > 0 || lowConfidence) {
      status = "warning";
    }

    const defaultIncluded = status !== "error" && duplicates.length === 0;
    const included =
      existingSelections?.has(row.tempId)
        ? Boolean(existingSelections.get(row.tempId))
        : defaultIncluded;

    return {
      ...row,
      included,
      duplicateReasons: duplicates,
      validationErrors: errors,
      status,
    };
  });
}

export function summarizeReviewRows(rows: ReviewStudentRow[]) {
  let ready = 0;
  let warnings = 0;
  let errors = 0;
  let selectedForImport = 0;

  for (const row of rows) {
    if (row.status === "ready") ready += 1;
    else if (row.status === "warning") warnings += 1;
    else errors += 1;

    if (row.included && row.validationErrors.length === 0) {
      selectedForImport += 1;
    }
  }

  return {
    total: rows.length,
    ready,
    warnings,
    errors,
    selectedForImport,
  };
}