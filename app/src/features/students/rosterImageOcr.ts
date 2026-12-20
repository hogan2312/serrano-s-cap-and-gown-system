/**
 * Roster image preparation and coordinate-aware table extraction.
 * Supports one or more tables printed side-by-side on the same page.
 */
export interface RosterOcrWord {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  confidence?: number;
}

export interface ParsedRosterRow {
  full_name: string;
  gown_size: string;
  row_number: number;
}

interface TableHeader {
  left: number;
  right: number;
  nameLeft: number;
  sizeLeft: number;
  bottom: number;
  headerHeight: number;
}

function centerY(word: RosterOcrWord) {
  return (word.y0 + word.y1) / 2;
}

function normalizeToken(value: string) {
  return value.toLowerCase().replace(/[^a-z]/g, "");
}

function groupWordsIntoLines(words: RosterOcrWord[]): RosterOcrWord[][] {
  const sorted = [...words].sort((a, b) => centerY(a) - centerY(b) || a.x0 - b.x0);
  const lines: RosterOcrWord[][] = [];
  for (const word of sorted) {
    const cy = centerY(word);
    const height = Math.max(1, word.y1 - word.y0);
    let best: RosterOcrWord[] | undefined;
    let bestDistance = Infinity;
    for (const line of lines) {
      const lineCenter = line.reduce((sum, item) => sum + centerY(item), 0) / line.length;
      const lineHeight = line.reduce((sum, item) => sum + (item.y1 - item.y0), 0) / line.length;
      const distance = Math.abs(lineCenter - cy);
      if (distance <= Math.max(5, Math.min(height, lineHeight) * 0.62) && distance < bestDistance) {
        best = line;
        bestDistance = distance;
      }
    }
    if (best) best.push(word);
    else lines.push([word]);
  }
  return lines.map((line) => line.sort((a, b) => a.x0 - b.x0)).sort((a, b) => centerY(a[0]) - centerY(b[0]));
}

function findTableHeaders(lines: RosterOcrWord[][]): TableHeader[] {
  const headers: TableHeader[] = [];
  for (const line of lines) {
    const noWords = line.filter((word) => /^no\.?$/i.test(word.text.trim()) || normalizeToken(word.text) === "no");
    if (!noWords.length) continue;
    for (const noWord of noWords) {
      const full = line.find((word) => word.x0 > noWord.x1 && normalizeToken(word.text) === "full");
      const name = line.find((word) => word.x0 > (full?.x1 ?? noWord.x1) && normalizeToken(word.text) === "name");
      const size = line.find((word) => word.x0 > (name?.x1 ?? noWord.x1) && normalizeToken(word.text) === "size");
      if (!full || !name || !size) continue;
      const nextNo = noWords.find((word) => word.x0 > size.x1);
      headers.push({
        left: Math.max(0, noWord.x0 - (noWord.x1 - noWord.x0)),
        right: nextNo ? (size.x1 + nextNo.x0) / 2 : Infinity,
        nameLeft: full.x0,
        sizeLeft: size.x0,
        bottom: Math.max(...line.map((word) => word.y1)),
        headerHeight: Math.max(1, ...line.map((word) => word.y1 - word.y0)),
      });
    }
  }
  headers.sort((a, b) => a.left - b.left);
  // The right edge of a table is the midpoint of the visual gutter to the next table.
  for (let index = 0; index < headers.length; index += 1) {
    const current = headers[index];
    const next = headers[index + 1];
    if (next) current.right = (current.sizeLeft + next.left) / 2;
  }
  return headers;
}

function cleanName(words: RosterOcrWord[]) {
  return words
    .sort((a, b) => a.x0 - b.x0)
    .map((word) => word.text.replace(/[|_]+/g, " ").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/^[,.;:]+|[,.;:]+$/g, "")
    .trim();
}

/** Extract one student per visual table row, not one student per OCR text line. */
export function parseRosterWords(words: RosterOcrWord[]): ParsedRosterRow[] {
  const usable = words.filter((word) => word.text?.trim() && Number.isFinite(word.x0) && Number.isFinite(word.y0));
  const lines = groupWordsIntoLines(usable);
  const headers = findTableHeaders(lines);
  const parsed: ParsedRosterRow[] = [];

  if (headers.length) {
    for (const header of headers) {
      const tableLines = lines.filter((line) => {
        const cy = line.reduce((sum, word) => sum + centerY(word), 0) / line.length;
        return cy > header.bottom && line.some((word) => word.x0 >= header.left && word.x0 < header.right);
      });
      for (const line of tableLines) {
        const cells = line.filter((word) => word.x0 >= header.left && word.x0 < header.right);
        const numberText = cells.filter((word) => word.x1 < header.nameLeft).map((word) => word.text).join("");
        const number = numberText.match(/^\D*(\d{1,3})\D*$/)?.[1];
        const nameWords = cells.filter((word) => word.x0 >= header.nameLeft && word.x1 < header.sizeLeft);
        const sizeText = cells.filter((word) => word.x0 >= header.sizeLeft).map((word) => word.text).join(" ");
        const size = sizeText.match(/(?:^|\D)([2-5]\d|60)(?:\D|$)/)?.[1];
        const fullName = cleanName(nameWords);
        if (number && fullName && size) {
          parsed.push({ full_name: fullName, gown_size: size, row_number: Number(number) });
        }
      }
    }
    // Sort by printed row number, preserving the original numbering across side-by-side tables.
    parsed.sort((a, b) => a.row_number - b.row_number);
    return deduplicateRows(parsed);
  }

  // Fallback for simple, single-column lists without recognizable table headers.
  for (const [index, line] of lines.entries()) {
    const text = line.map((word) => word.text).join(" ").replace(/\s+/g, " ").trim();
    const match = text.match(/^\s*(\d{1,3})[.)-]?\s+(.+?)\s+([2-5]\d|60)\s*$/);
    if (match) parsed.push({ full_name: match[2].trim(), gown_size: match[3], row_number: Number(match[1]) || index + 1 });
  }
  parsed.sort((a, b) => a.row_number - b.row_number);
  return deduplicateRows(parsed);
}

function deduplicateRows(rows: ParsedRosterRow[]) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = `${row.row_number}|${row.full_name.toLowerCase()}|${row.gown_size}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Create a higher-resolution grayscale/contrast copy for OCR while retaining the original. */
export async function preprocessRosterImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(2.5, Math.max(1.5, 1800 / Math.max(bitmap.width, bitmap.height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Image preprocessing is unavailable in this browser.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = image.data;
    // Grayscale + mild contrast normalization keeps thin table rules and text visible.
    for (let index = 0; index < data.length; index += 4) {
      const gray = 0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2];
      const contrasted = Math.max(0, Math.min(255, (gray - 128) * 1.28 + 128));
      data[index] = contrasted;
      data[index + 1] = contrasted;
      data[index + 2] = contrasted;
    }
    context.putImageData(image, 0, 0);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Unable to prepare the roster image.")), "image/png");
    });
  } finally {
    bitmap.close();
  }
}
