# SCAG Students & Labels update

## Included
- School-year graduation level: Kinder, Grade 6 Elementary, Grade 12 SHS.
- Gown classification: OLD, NEW, ANY.
- Student workflow: academic-year school cards → sections → student list.
- Manual student create/edit/archive/restore and search.
- Gown-size history, including initial assigned size and subsequent changes.
- Excel/XLSX/CSV template, import preview, duplicate/missing-field validation, editable rows, and import summary.
- Roster image OCR preview using Tesseract.js; the user must review/correct all extracted data before import.
- Printable student labels.
- Import batch summary is stored; source files are not uploaded or stored by SCAG.

## Apply database migration
From the project root:

```powershell
supabase db push --remote
```

The new migration is `supabase/migrations/202612120007_students_labels_and_school_classification.sql`.
Do not rename or edit migrations already applied remotely. Confirm the migration list before applying if the remote history differs.

## Install frontend dependencies
From the app directory containing `package.json`:

```powershell
npm install
npm run build
npm run dev
```

New browser dependencies: `xlsx` for Excel/CSV processing and `tesseract.js` for in-browser OCR.

## Image roster note
This version performs in-browser OCR, not cloud AI vision. It extracts text and recognizes common gown-size tokens on the same line as a student name. Handwriting, tilted images, multi-column rosters, or low-quality photographs may require manual correction or may not parse. The editable review table is mandatory before saving. No OpenAI/API secret is embedded in the browser. A later AI-vision enhancement would require a secured server-side Edge Function and a configured provider API key.

## Import behavior
- Supported Excel inputs: `.xlsx`, `.xls`, `.csv`.
- Required columns: `Student Name` (or `Full Name`/`Name`) and `Gown Size` (or `Size`).
- Existing duplicate names in the selected section and duplicates within the file are flagged.
- Valid rows can be imported while invalid rows remain excluded; the summary records imported and invalid counts.
- Uploaded file bytes are processed in the browser and are not uploaded to Supabase.

## Important test cases
1. Add a school-year registration with each graduation level and each gown classification, including ANY.
2. Create a student manually and confirm an initial size-history entry exists.
3. Change gown size and confirm old/new sizes appear in history.
4. Import a valid and invalid Excel file; confirm only valid rows are inserted.
5. Scan a clear roster image; correct the preview and confirm the source image is not retained.
6. Generate labels and verify school, section, student name, and gown size.
7. Confirm the new tables respect `operations.read` and `operations.manage` permissions.
