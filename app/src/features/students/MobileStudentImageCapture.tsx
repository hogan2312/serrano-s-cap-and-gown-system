import { useEffect, useRef, useState } from "react";
import type { OcrExtractedRow, StudentListOcrProvider } from "./ocrImport";

type CapturedPage = { id: string; file: File; rotation: number; previewUrl: string };

interface MobileStudentImageCaptureProps {
  provider: StudentListOcrProvider;
  onRowsReady: (rows: OcrExtractedRow[], warnings: string[]) => void;
  onCancel: () => void;
}

/** Multi-page mobile capture queue for camera or existing image files. */
export function MobileStudentImageCapture({ provider, onRowsReady, onCancel }: MobileStudentImageCaptureProps) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [pages, setPages] = useState<CapturedPage[]>([]);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const pagesRef = useRef<CapturedPage[]>([]);
  pagesRef.current = pages;
  useEffect(() => () => {
    pagesRef.current.forEach((page) => URL.revokeObjectURL(page.previewUrl));
  }, []);

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const additions = Array.from(files).filter((file) => file.type.startsWith("image/"));
    if (!additions.length) { setError("Choose JPG, PNG, or another supported image."); return; }
    setPages((current) => [...current, ...additions.map((file) => ({
      id: `${file.name}-${file.lastModified}-${Math.random()}`,
      file,
      rotation: 0,
      previewUrl: URL.createObjectURL(file),
    }))]);
    setError("");
  };

  const removePage = (id: string) => setPages((current) => {
    const page = current.find((item) => item.id === id);
    if (page) URL.revokeObjectURL(page.previewUrl);
    return current.filter((item) => item.id !== id);
  });

  const processPages = async () => {
    if (!pages.length || processing) return;
    setProcessing(true); setError("");
    try {
      const blobs = await Promise.all(pages.map(async (page) => {
        if (page.rotation % 360 === 0) return page.file;
        const image = new Image(); image.src = page.previewUrl;
        await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("Unable to read an image page.")); });
        const canvas = document.createElement("canvas");
        const swap = page.rotation % 180 !== 0;
        canvas.width = swap ? image.naturalHeight : image.naturalWidth;
        canvas.height = swap ? image.naturalWidth : image.naturalHeight;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Image processing is unavailable in this browser.");
        context.translate(canvas.width / 2, canvas.height / 2);
        context.rotate((page.rotation * Math.PI) / 180);
        context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not prepare image.")), "image/jpeg", 0.92));
        return blob;
      }));
      const result = await provider.extractRows(blobs);
      onRowsReady(result.rows, result.warnings);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "OCR processing failed. Please retry.");
    } finally { setProcessing(false); }
  };

  return <section className="scag-mobile-card scag-mobile-ocr-capture">
    <header><h2>Import student list</h2><p>Capture each printed page or choose images from your device. Review is required before saving.</p></header>
    <div className="scag-mobile-ocr-actions">
      <button type="button" onClick={() => cameraRef.current?.click()} disabled={processing}>Take a Picture</button>
      <button type="button" onClick={() => galleryRef.current?.click()} disabled={processing}>Upload an Image</button>
      <input ref={cameraRef} hidden type="file" accept="image/*" capture="environment" onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} />
      <input ref={galleryRef} hidden type="file" accept="image/*" multiple onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} />
    </div>
    <div className="scag-mobile-ocr-pages">
      {pages.map((page, index) => <article key={page.id}>
        <img src={page.previewUrl} alt={`Roster page ${index + 1}`} style={{ transform: `rotate(${page.rotation}deg)` }} />
        <div><strong>Page {index + 1}</strong><span>{page.file.name}</span></div>
        <button type="button" onClick={() => setPages((current) => current.map((item) => item.id === page.id ? { ...item, rotation: (item.rotation + 90) % 360 } : item))}>Rotate</button>
        <button type="button" onClick={() => removePage(page.id)}>Remove</button>
      </article>)}
    </div>
    {error && <p role="alert" className="scag-mobile-ocr-error">{error}</p>}
    <footer><button type="button" onClick={onCancel} disabled={processing}>Cancel</button><button type="button" onClick={() => void processPages()} disabled={!pages.length || processing}>{processing ? "Reading pages…" : `Review ${pages.length} page${pages.length === 1 ? "" : "s"}`}</button></footer>
  </section>;
}
