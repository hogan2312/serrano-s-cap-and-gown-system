SCAG Phase 3.1 — Build Optimization

Changes:
- SchoolManagementPage now lazy-loads AcademicYearsSchoolsPage and StudentsPage separately.
- The selected school-management tab is loaded on demand, with an accessible loading fallback.
- Existing XLSX and Tesseract imports in StudentsPage were already dynamic imports; they were preserved.
- AppShell already lazy-loads top-level feature pages; this was preserved.
- No database, authentication, permissions, or business-logic changes.

Validation:
- Static inspection confirms the XLSX and Tesseract imports remain dynamic.
- A full production build was not completed in this environment because npm ci timed out before TypeScript and Vite executables were installed.
- Run npm ci and npm run build locally to verify.

Security note:
- The source archive supplied for this phase contained a root .env file. It is intentionally excluded from this output archive.
- Keep your local .env file outside shared archives. If it contained a Supabase service-role key or other privileged secret and was shared anywhere untrusted, rotate it.
