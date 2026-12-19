import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { OcrExtractedRow, StudentListOcrProvider } from "./ocrImport";

type Point = { x: number; y: number };
type CapturedPage = { id: string; file: File; rotation: number; previewUrl: string; processedBlob?: Blob };
type OcrProgress = { currentPage: number; totalPages: number; stage: "starting" | "reading" | "complete" };

interface MobileStudentImageCaptureProps {
  provider: StudentListOcrProvider;
  onRowsReady: (rows: OcrExtractedRow[], warnings: string[]) => void;
  onCancel: () => void;
  onUploadSpreadsheet: () => void;
}

const DEFAULT_CORNERS: Point[] = [{ x: 5, y: 5 }, { x: 95, y: 5 }, { x: 95, y: 95 }, { x: 5, y: 95 }];

async function loadImage(source: Blob | string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = typeof source === "string" ? source : URL.createObjectURL(source);
  await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("Unable to read the selected image.")); });
  return image;
}

async function inspectImage(file: File, pageNumber: number): Promise<string[]> {
  const warnings: string[] = [];
  const image = await loadImage(file);
  try {
    if (image.naturalWidth < 1200 || image.naturalHeight < 800) warnings.push(`Page ${pageNumber}: the image resolution is low. A sharper, closer photo may improve recognition.`);
    const canvas = document.createElement("canvas"); canvas.width = 32; canvas.height = 32;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (context) {
      context.drawImage(image, 0, 0, 32, 32);
      const pixels = context.getImageData(0, 0, 32, 32).data;
      let luminance = 0;
      for (let i = 0; i < pixels.length; i += 4) luminance += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
      luminance /= pixels.length / 4;
      if (luminance < 65) warnings.push(`Page ${pageNumber}: the image appears dark. Improve the lighting if the text is difficult to read.`);
      if (luminance > 242) warnings.push(`Page ${pageNumber}: the image appears overexposed. Check whether the printed text is still visible.`);
    }
  } finally { if (image.src.startsWith("blob:")) URL.revokeObjectURL(image.src); }
  return warnings;
}

function solveLinearSystem(matrix: number[][], values: number[]): number[] {
  const n = values.length;
  const a = matrix.map((row, i) => [...row, values[i]]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) < 1e-10) throw new Error("Move the four corners so they form a clear page shape.");
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = col; j <= n; j += 1) a[col][j] /= divisor;
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j <= n; j += 1) a[row][j] -= factor * a[col][j];
    }
  }
  return a.map((row) => row[n]);
}

async function straightenAndCrop(file: File, rotation: number, corners: Point[]): Promise<Blob> {
  const image = await loadImage(file);
  try {
    const rotated = document.createElement("canvas");
    const swap = rotation % 180 !== 0;
    rotated.width = swap ? image.naturalHeight : image.naturalWidth;
    rotated.height = swap ? image.naturalWidth : image.naturalHeight;
    const rctx = rotated.getContext("2d");
    if (!rctx) throw new Error("Image processing is unavailable in this browser.");
    rctx.translate(rotated.width / 2, rotated.height / 2); rctx.rotate((rotation * Math.PI) / 180);
    rctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);

    const source = corners.map((p) => ({ x: (p.x / 100) * rotated.width, y: (p.y / 100) * rotated.height }));
    const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
    const outW = Math.max(400, Math.min(2400, Math.round(Math.max(distance(source[0], source[1]), distance(source[3], source[2])))));
    const outH = Math.max(400, Math.min(3200, Math.round(Math.max(distance(source[0], source[3]), distance(source[1], source[2])))));
    const destination = [{ x: 0, y: 0 }, { x: outW, y: 0 }, { x: outW, y: outH }, { x: 0, y: outH }];
    const equations: number[][] = []; const values: number[] = [];
    destination.forEach((d, i) => {
      const s = source[i];
      equations.push([d.x, d.y, 1, 0, 0, 0, -s.x * d.x, -s.x * d.y]); values.push(s.x);
      equations.push([0, 0, 0, d.x, d.y, 1, -s.y * d.x, -s.y * d.y]); values.push(s.y);
    });
    const [a, b, c, d, e, f, g, h] = solveLinearSystem(equations, values);
    const srcCtx = rotated.getContext("2d", { willReadFrequently: true });
    const dst = document.createElement("canvas"); dst.width = outW; dst.height = outH;
    const dstCtx = dst.getContext("2d", { willReadFrequently: true });
    if (!srcCtx || !dstCtx) throw new Error("Image processing is unavailable in this browser.");
    const src = srcCtx.getImageData(0, 0, rotated.width, rotated.height);
    const output = dstCtx.createImageData(outW, outH);
    for (let y = 0; y < outH; y += 1) for (let x = 0; x < outW; x += 1) {
      const denominator = g * x + h * y + 1;
      const sx = (a * x + b * y + c) / denominator;
      const sy = (d * x + e * y + f) / denominator;
      const ix = Math.max(0, Math.min(rotated.width - 1, Math.round(sx)));
      const iy = Math.max(0, Math.min(rotated.height - 1, Math.round(sy)));
      const from = (iy * rotated.width + ix) * 4; const to = (y * outW + x) * 4;
      output.data[to] = src.data[from]; output.data[to + 1] = src.data[from + 1]; output.data[to + 2] = src.data[from + 2]; output.data[to + 3] = 255;
    }
    dstCtx.putImageData(output, 0, 0);
    return await new Promise<Blob>((resolve, reject) => dst.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Could not prepare the corrected page.")), "image/jpeg", 0.92));
  } finally { if (image.src.startsWith("blob:")) URL.revokeObjectURL(image.src); }
}

export function MobileStudentImageCapture({ provider, onRowsReady, onCancel, onUploadSpreadsheet }: MobileStudentImageCaptureProps) {
  const cameraRef = useRef<HTMLInputElement>(null); const galleryRef = useRef<HTMLInputElement>(null);
  const [pages, setPages] = useState<CapturedPage[]>([]); const [processing, setProcessing] = useState(false);
  const [error, setError] = useState(""); const [progress, setProgress] = useState<OcrProgress | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null); const [corners, setCorners] = useState<Point[]>(DEFAULT_CORNERS);
  const [editorUrl, setEditorUrl] = useState(""); const [editorAspect, setEditorAspect] = useState("3 / 4"); const dragIndex = useRef<number | null>(null);
  const pagesRef = useRef<CapturedPage[]>([]); pagesRef.current = pages;
  const editingPage = pages.find((page) => page.id === editingId) ?? null;
  useEffect(() => () => { pagesRef.current.forEach((page) => URL.revokeObjectURL(page.previewUrl)); }, []);
  useEffect(() => { if (!editingPage) { setEditorUrl(""); return; } setEditorUrl(editingPage.previewUrl); setCorners(DEFAULT_CORNERS.map((p) => ({ ...p }))); }, [editingId]);

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const additions = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!additions.length) { setError("Choose JPG, PNG, or another supported image."); return; }
    setPages((current) => [...current, ...additions.map((file) => ({ id: `${file.name}-${file.lastModified}-${Math.random()}`, file, rotation: 0, previewUrl: URL.createObjectURL(file) }))]); setError("");
  };
  const removePage = (id: string) => setPages((current) => { const page = current.find((item) => item.id === id); if (page) URL.revokeObjectURL(page.previewUrl); return current.filter((item) => item.id !== id); });
  const movePage = (index: number, direction: -1 | 1) => setPages((current) => { const target = index + direction; if (target < 0 || target >= current.length) return current; const next = [...current]; [next[index], next[target]] = [next[target], next[index]]; return next; });
  const openEditor = (page: CapturedPage) => { setEditingId(page.id); setEditorUrl(page.previewUrl); setCorners(DEFAULT_CORNERS.map((p) => ({ ...p }))); };
  const saveCrop = async () => {
    if (!editingPage) return;
    try {
      const blob = await straightenAndCrop(editingPage.file, editingPage.rotation, corners);
      const file = new File([blob], `${editingPage.file.name.replace(/\.[^.]+$/, "")}-corrected.jpg`, { type: "image/jpeg" });
      const previewUrl = URL.createObjectURL(blob);
      setPages((current) => current.map((page) => page.id === editingPage.id ? { ...page, file, rotation: 0, processedBlob: blob, previewUrl } : page));
      URL.revokeObjectURL(editingPage.previewUrl); setEditingId(null); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to crop this page."); }
  };
  const updateCorner = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragIndex.current === null) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
    setCorners((current) => current.map((point, index) => index === dragIndex.current ? { x, y } : point));
  };
  const processPages = async () => {
    if (!pages.length || processing) return;
    setProcessing(true); setError(""); setProgress({ currentPage: 1, totalPages: pages.length, stage: "starting" });
    try {
      const qualityWarnings = (await Promise.all(pages.map((page, index) => inspectImage(page.file, index + 1)))).flat();
      const blobs = pages.map((page) => page.processedBlob ?? page.file);
      const result = await provider.extractRows(blobs, setProgress);
      onRowsReady(result.rows, [...qualityWarnings, ...result.warnings]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "OCR processing failed. Please retry."); }
    finally { setProcessing(false); setProgress(null); }
  };

  return <section className="scag-mobile-card scag-mobile-ocr-capture">
    <header><h2>Import students</h2><p>Take photos of a printed roster, upload images, or import Excel/CSV. Scanned records are reviewed before anything is saved.</p></header>
    <div className="scag-mobile-ocr-actions">
      <button type="button" onClick={() => cameraRef.current?.click()} disabled={processing}>Take a Picture</button>
      <button type="button" onClick={() => galleryRef.current?.click()} disabled={processing}>Upload an Image</button>
      <button type="button" onClick={onUploadSpreadsheet} disabled={processing}>Upload Excel / CSV</button>
      <input ref={cameraRef} hidden type="file" accept="image/*" capture="environment" onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} />
      <input ref={galleryRef} hidden type="file" accept="image/*" multiple onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} />
    </div>
    {pages.length > 0 && <div className="scag-mobile-ocr-pages">
      <div className="scag-mobile-ocr-queue-heading"><strong>{pages.length} page{pages.length === 1 ? "" : "s"} queued</strong><span>Arrange pages in reading order</span></div>
      {pages.map((page, index) => <article key={page.id}>
        <img src={page.previewUrl} alt={`Roster page ${index + 1}`} style={{ transform: `rotate(${page.rotation}deg)` }} />
        <div className="scag-mobile-ocr-page-meta"><strong>Page {index + 1}</strong><span>{page.file.name}</span></div>
        <div className="scag-mobile-ocr-page-actions">
          <button type="button" onClick={() => movePage(index, -1)} disabled={processing || index === 0} aria-label={`Move page ${index + 1} up`}>↑</button>
          <button type="button" onClick={() => movePage(index, 1)} disabled={processing || index === pages.length - 1} aria-label={`Move page ${index + 1} down`}>↓</button>
          <button type="button" onClick={() => setPages((current) => current.map((item) => item.id === page.id ? { ...item, rotation: (item.rotation + 90) % 360, processedBlob: undefined } : item))} disabled={processing}>Rotate</button>
          <button type="button" onClick={() => openEditor(page)} disabled={processing}>Crop & straighten</button>
          <button type="button" onClick={() => removePage(page.id)} disabled={processing}>Remove</button>
        </div>
      </article>)}
    </div>}
    {processing && <div className="scag-mobile-ocr-progress" role="status" aria-live="polite"><strong>Preparing and reading your roster…</strong><span>{progress?.stage === "reading" ? `Reading page ${progress.currentPage} of ${progress.totalPages}` : "Checking image quality"}</span><progress max={Math.max(progress?.totalPages ?? pages.length, 1)} value={progress?.currentPage ?? 0} /></div>}
    {error && <p role="alert" className="scag-mobile-ocr-error">{error}</p>}
    <footer><button type="button" onClick={onCancel} disabled={processing}>Cancel</button><button type="button" onClick={() => void processPages()} disabled={!pages.length || processing}>{processing ? "Reading pages…" : `Review ${pages.length} page${pages.length === 1 ? "" : "s"}`}</button></footer>
    {editingPage && <div className="scag-ocr-crop-backdrop" role="dialog" aria-modal="true" aria-label="Crop and straighten roster page">
      <div className="scag-ocr-crop-dialog"><div className="scag-ocr-crop-heading"><div><h3>Crop & straighten</h3><p>Drag the four purple corners to the edges of the printed page.</p></div><button type="button" onClick={() => setEditingId(null)} aria-label="Close crop editor">×</button></div>
        <div className="scag-ocr-crop-stage" style={{ aspectRatio: editorAspect }}>
          <img src={editorUrl} alt="Roster page to crop" onLoad={(event) => setEditorAspect(`${event.currentTarget.naturalWidth} / ${event.currentTarget.naturalHeight}`)} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" onPointerMove={updateCorner} onPointerUp={() => { dragIndex.current = null; }} onPointerCancel={() => { dragIndex.current = null; }}>
            <polygon points={corners.map((p) => `${p.x},${p.y}`).join(" ")} />
            {corners.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="3.2" onPointerDown={(event) => { event.preventDefault(); dragIndex.current = index; event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId); }} />)}
          </svg>
        </div>
        <div className="scag-ocr-crop-actions"><button type="button" onClick={() => setCorners(DEFAULT_CORNERS.map((p) => ({ ...p })))}>Reset corners</button><button type="button" onClick={() => setEditingId(null)}>Cancel</button><button type="button" onClick={() => void saveCrop()}>Apply crop</button></div>
      </div>
    </div>}
  </section>;
}
