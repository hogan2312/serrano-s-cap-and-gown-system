import type { OcrExtractedRow, StudentListOcrProvider } from "./ocrImport";

/** Browser-side OCR adapter. Images are processed locally and are not uploaded. */
export class TesseractStudentListOcrProvider implements StudentListOcrProvider {
  async extractRows(
    images: Blob[],
    onProgress?: (progress: { currentPage: number; totalPages: number; stage: "starting" | "reading" | "complete" }) => void,
  ): Promise<{ rows: OcrExtractedRow[]; warnings: string[] }> {
    if (!images.length) throw new Error("Add at least one roster image first.");
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng");
    const rows: OcrExtractedRow[] = [];
    const warnings: string[] = [];

    try {
      for (let pageIndex = 0; pageIndex < images.length; pageIndex += 1) {
        onProgress?.({ currentPage: pageIndex + 1, totalPages: images.length, stage: "reading" });
        const image = images[pageIndex];
        if (image.size < 20_000) warnings.push(`Page ${pageIndex + 1} is unusually small; check image clarity.`);
        const result = await worker.recognize(image);
        const lines = result.data.text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
        let pageRows = 0;

        for (const [lineIndex, line] of lines.entries()) {
          // Only accept a trailing 2-digit gown size; never infer missing values.
          const sizeMatch = line.match(/(?:^|\s)(\d{2})\s*$/);
          if (!sizeMatch || sizeMatch.index === undefined) continue;
          const studentName = line.slice(0, sizeMatch.index)
            .replace(/^\s*\d+[.)-]?\s*/, "")
            .replace(/[|,:;\t]+/g, " ")
            .replace(/\s{2,}/g, " ")
            .trim();
          if (!studentName) continue;
          const size = sizeMatch[1];
          const sizeValid = Number(size) >= 20 && Number(size) <= 60;
          rows.push({
            tempId: `ocr-${pageIndex}-${lineIndex}-${rows.length}`,
            pageIndex,
            studentName,
            studentNumber: null,
            gownSize: size,
            confidence: {
              studentName: result.data.confidence / 100,
              studentNumber: 0,
              gownSize: sizeValid ? result.data.confidence / 100 : 0.2,
            },
            rawText: line,
          });
          pageRows += 1;
        }
        if (!pageRows) warnings.push(`No name-and-size rows were recognized on page ${pageIndex + 1}.`);
        onProgress?.({ currentPage: pageIndex + 1, totalPages: images.length, stage: "complete" });
      }
    } finally {
      await worker.terminate();
    }

    if (!rows.length) throw new Error("No student rows were recognized. Use a clearer, straight-on image or correct the roster manually.");
    return { rows, warnings };
  }
}
