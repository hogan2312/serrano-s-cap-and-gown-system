# SCAG roster OCR improvements

- Added browser-side image enhancement: resolution upscaling, grayscale conversion, and contrast normalization.
- OCR evaluates both the original and enhanced image and keeps the extraction with the most complete rows.
- Added coordinate-aware table/header detection for `No.`, `Full Name`, and `Size` columns.
- Each detected table is parsed independently, allowing two side-by-side roster tables to share the same visual row without merging student names.
- Student rows are reconstructed from word bounding boxes and sorted by their printed roster number.
- Kept the existing import preview and validation flow; OCR results are not inserted until the user confirms the import.
- Updated both the Students page image-import path and the reusable Tesseract provider to use the same parser.

## Runtime notes

OCR runs locally in the browser. Image preprocessing uses the browser Canvas and `createImageBitmap` APIs. Camera capture still requires HTTPS (or localhost) and explicit browser permission; these OCR changes do not bypass device permission prompts.
