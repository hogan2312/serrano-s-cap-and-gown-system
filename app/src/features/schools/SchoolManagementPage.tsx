import { lazy, Suspense } from "react";

const AcademicYearsSchoolsPage = lazy(() => import("./AcademicYearsSchoolsPage"));

export default function SchoolManagementPage() {
  return (
    <div className="school-management-page">
      <div className="school-management-panel">
        <Suspense fallback={<div className="loading-screen" role="status">Loading school directory…</div>}>
          <AcademicYearsSchoolsPage />
        </Suspense>
      </div>
    </div>
  );
}
