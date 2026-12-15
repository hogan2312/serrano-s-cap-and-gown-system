import { lazy, Suspense } from "react";

const AcademicYearsSchoolsPage = lazy(() => import("./AcademicYearsSchoolsPage"));

export default function SchoolManagementPage() {
  return (
    <div className="school-management-page">
      <header className="school-management-intro">
        <div>
          <p className="eyebrow">REGISTRATION</p>
          <h1>Schools</h1>
          <p>Manage registered schools and their academic-year participation, then encode sections and students together in the student workflow.</p>
        </div>

      </header>
      <div className="school-management-panel">
        <Suspense fallback={<div className="loading-screen" role="status">Loading school directory…</div>}>
          <AcademicYearsSchoolsPage />
        </Suspense>
      </div>
    </div>
  );
}
