import type { OcrExtractedRow, StudentListOcrProvider } from "./ocrImport";
import { parseRosterWords, preprocessRosterImage, type RosterOcrWord } from "./rosterImageOcr";

/** Browser-side OCR adapter. Images are processed locally and are not uploaded. */
export class TesseractStudentListOcrProvider implements StudentListOcrProvider {
  async extractRows(images: Blob[]): Promise<{ rows: OcrExtractedRow[]; warnings: string[] }> {
    if (!images.length) throw new Error("Add at least one roster image first.");
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng");
    const rows: OcrExtractedRow[] = [];
    const warnings: string[] = [];

    try {
      for (let pageIndex = 0; pageIndex < images.length; pageIndex += 1) {
        const original = images[pageIndex];
        if (original.size < 20_000) warnings.push(`Page ${pageIndex + 1} is unusually small; check image clarity.`);
        const enhanced = await preprocessRosterImage(original);
        let best: ReturnType<typeof parseRosterWords> = [];
        let bestMeanConfidence = 0;

        for (const candidate of [original, enhanced]) {
          const result = await worker.recognize(candidate);
          type TesseractWord = {
            text: string;
            confidence?: number;
            bbox: { x0: number; y0: number; x1: number; y1: number };
          };
          const words: RosterOcrWord[] = ((result.data as unknown as { words?: TesseractWord[] }).words ?? [])
            .filter((word) => word.text?.trim() && word.bbox)
            .map((word) => ({ text: word.text, confidence: word.confidence, ...word.bbox }));
          const extracted = parseRosterWords(words);
          const meanConfidence = words.length
            ? words.reduce((sum, word) => sum + (word.confidence ?? 0), 0) / words.length
            : 0;
          if (extracted.length > best.length || (extracted.length === best.length && meanConfidence > bestMeanConfidence)) {
            best = extracted;
            bestMeanConfidence = meanConfidence;
          }
        }

        best.forEach((row, index) => {
          const confidence = Math.max(0, Math.min(1, bestMeanConfidence / 100));
          rows.push({
            tempId: `ocr-${pageIndex}-${row.row_number}-${index}`,
            pageIndex,
            studentName: row.full_name,
            studentNumber: String(row.row_number),
            gownSize: row.gown_size,
            confidence: {
              studentName: confidence,
              studentNumber: confidence,
              gownSize: confidence,
            },
            rawText: `${row.row_number} ${row.full_name} ${row.gown_size}`,
          });
        });
        if (!best.length) warnings.push(`No complete student rows were recognized on page ${pageIndex + 1}.`);
      }
    } finally {
      await worker.terminate();
    }

    if (!rows.length) throw new Error("No student rows were recognized. Use a clearer, straight-on image or correct the roster manually.");
    return { rows, warnings };
  }
}
