import { PageSkeleton } from "../../components/ui/PageSkeleton";
import { lazy, Suspense } from "react";

const AcademicYearsSchoolsPage = lazy(() => import("./AcademicYearsSchoolsPage"));

export default function SchoolManagementPage() {
  return (
    <div className="school-management-page">
      <div className="school-management-panel">
        <Suspense fallback={<PageSkeleton variant="records" label="Loading school directory" />}>
          <AcademicYearsSchoolsPage />
        </Suspense>
      </div>
    </div>
  );
}
