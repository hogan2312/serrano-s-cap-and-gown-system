import type { ImportRow } from "./students.types";
import { parseRosterWords, preprocessRosterImage, type RosterOcrWord } from "./rosterImageOcr";

/** Apply the roster's existing validation rules without coupling them to React state. */
export function validateStudentImportRows(
  rows: ImportRow[],
  existingNames: ReadonlySet<string> = new Set<string>(),
): ImportRow[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const errors = [...row.errors];
    const key = row.full_name.trim().toLowerCase();

    if (!row.full_name.trim()) errors.push("Missing student name");
    if (!row.gown_size.trim()) errors.push("Missing gown size");
    else if (
      !/^\d+$/.test(row.gown_size.trim()) ||
      Number(row.gown_size) < 20 ||
      Number(row.gown_size) > 60
    ) {
      errors.push("Gown size must be a whole number from 20 to 60");
    }
    if (key && existingNames.has(key)) {
      errors.push("Student already exists in this section");
    }
    if (key && seen.has(key)) {
      errors.push("Duplicate name in uploaded list");
    }
    if (key) seen.add(key);

    return { ...row, errors: [...new Set(errors)] };
  });
}

/** Convert worksheet rows into the same import preview model used by roster OCR. */
export function normalizeSpreadsheetRows(
  raw: unknown[][],
  existingNames: ReadonlySet<string> = new Set<string>(),
): ImportRow[] {
  const headerIndex = raw.findIndex((row) =>
    row.some((cell) =>
      /student\s*name|full\s*name|^name$/i.test(String(cell ?? "").trim()),
    ),
  );
  const start = headerIndex >= 0 ? headerIndex : 0;
  const headers = (raw[start] ?? []).map((cell) =>
    String(cell ?? "").trim().toLowerCase(),
  );
  const nameIndex = headers.findIndex((value) =>
    /student\s*name|full\s*name|^name$/.test(value),
  );
  const sizeIndex = headers.findIndex((value) =>
    /gown\s*size|^size$/.test(value),
  );

  const rows = raw
    .slice(start + 1)
    .map((row, index) => ({
      full_name: String(row[nameIndex >= 0 ? nameIndex : 0] ?? "").trim(),
      gown_size: String(row[sizeIndex >= 0 ? sizeIndex : 1] ?? "").trim(),
      row_number: start + index + 2,
      errors: [],
    }))
    .filter((row) => row.full_name || row.gown_size);

  return validateStudentImportRows(rows, existingNames);
}

/**
 * Extract roster rows locally from an uploaded image. The original and enhanced
 * images are both evaluated, retaining the existing best-result and text-fallback
 * behavior. No image is uploaded to a server.
 */
export async function extractRosterImageRows(file: File): Promise<ImportRow[]> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");

  try {
    const enhanced = await preprocessRosterImage(file);
    const candidates = [file, enhanced];
    let bestRows: ImportRow[] = [];
    let bestConfidence = 0;
    let bestRawText = "";

    for (const candidate of candidates) {
      const result = await worker.recognize(candidate);
      type TesseractWord = {
        text: string;
        confidence?: number;
        bbox: { x0: number; y0: number; x1: number; y1: number };
      };
      const words: RosterOcrWord[] = (
        (result.data as unknown as { words?: TesseractWord[] }).words ?? []
      )
        .filter((word) => word.text?.trim() && word.bbox)
        .map((word) => ({
          text: word.text,
          confidence: word.confidence,
          ...word.bbox,
        }));

      const extracted = parseRosterWords(words);
      const confidence = extracted.reduce(
        (sum, row) => sum + (row.full_name ? 1 : 0),
        0,
      );

      if (
        extracted.length > bestRows.length ||
        (extracted.length === bestRows.length && confidence > bestConfidence)
      ) {
        bestRows = extracted.map((row) => ({
          full_name: row.full_name,
          gown_size: row.gown_size,
          row_number: row.row_number,
          errors: [],
        }));
        bestConfidence = confidence;
        bestRawText = result.data.text;
      }
    }

    if (!bestRows.length) {
      const lines = bestRawText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      for (const line of lines) {
        const match = line.match(/^\s*(\d{1,3})[.)-]?\s+(.+?)\s+([2-5]\d|60)\s*$/);
        if (match) {
          bestRows.push({
            full_name: match[2].trim(),
            gown_size: match[3],
            row_number: Number(match[1]),
            errors: [],
          });
        }
      }
    }

    if (!bestRows.length) {
      throw new Error(
        "No complete student rows were detected. Use a clear, straight-on image with visible No., Full Name and Size columns.",
      );
    }
    return bestRows;
  } finally {
    await worker.terminate();
  }
}
