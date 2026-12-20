# SCAG Schools Workflow Update

## Navigation
- Schools directory → Open School → school sections → select section → student roster.
- Removed the Students / Labels / OCR tool-tab navigation from the section workspace.
- The school directory no longer shows an Active status indicator.
- Grade level (Kinder, Grade 6, Grade 12) is displayed with the school name.
- Section workspace keeps the selected school-year and section context.

## Section workspace
- Student roster remains the main section page with the existing search, pagination, archive, import, and student editing behavior.
- Student label PDF/Word exports and blank label templates remain under **More actions**.
- Removed the separate **Scan Student List** action and standalone camera/review page.
- **Import Lists** is now the single entry point for importing Excel/CSV files or roster images.
- Roster Image mode offers separate native **Take a photo** and **Choose from files / photos** controls. Extracted rows are reviewed and validated in the import modal before saving.
- Section add/edit/archive/restore actions remain available in the school workspace with confirmation for archive/restore.

## Camera and file picker compatibility
- The roster image controls use real, full-area native file-input labels instead of relying on a programmatic click against a hidden input. This improves compatibility with mobile Safari and installed PWAs.
- Camera capture uses `accept="image/*"` with `capture="environment"`; file/gallery selection uses a separate image input without `capture`, so the device can show its normal file/photo picker.
- Camera capture behavior depends on browser/device support. If the camera option still does not appear on a deployed site, test using the HTTPS site in the device's normal browser and check the browser/OS camera permission.

## Verification
- Source edits were reviewed. A complete TypeScript/build verification could not be completed because the uploaded archive does not include the project TypeScript configuration and the extracted dependency/type-definition tree is incomplete. Run `npm run build` in the complete project after replacing `src`.

## Follow-up: tabular roster OCR, camera and routing
- Roster image OCR now uses Tesseract word bounding boxes to detect the `No.`, `Full Name`, and `Size` columns. It separates each side-by-side table into independent student records instead of parsing an entire horizontal image line as one student.
- Rows are only accepted when a roster number, a name and a two-digit size are detected. The existing preview/validation step remains the final review before import.
- `Take a photo` now opens a live device-camera dialog through `navigator.mediaDevices.getUserMedia`, requests browser camera permission, uses the environment-facing camera when available, and captures a JPEG for the same OCR preview flow. The file/photo picker remains available as a fallback.
- Added nested-path ownership routing for all major app modules so direct URLs and refreshes resolve to the correct page shell, not only the school workspace.
- Camera access requires a secure context (HTTPS, or localhost during development) and the user must grant camera permission in the browser/OS. No separate native device permission declaration is needed for a browser/PWA; the browser permission prompt controls access.
