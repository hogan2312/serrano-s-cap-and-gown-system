import { useState } from "react";
import AcademicYearsSchoolsPage from "./AcademicYearsSchoolsPage";
import StudentsPage from "../students/StudentsPage";
import "./school-management.css";

type Section = "setup" | "directory";

export default function SchoolManagementPage() {
  const [section, setSection] = useState<Section>("setup");

  return (
    <div className="school-management-page">
      <header className="school-management-intro">
        <div>
          <p className="eyebrow">REGISTRATION & ACADEMIC SETUP</p>
          <h1>School Management</h1>
          <p>Manage academic years, registered schools, sections, student records, and printable labels in one workspace.</p>
        </div>
        <div className="school-management-flow" aria-label="Management workflow">
          <span>Academic year</span><i>›</i><span>Schools</span><i>›</i><span>Sections</span><i>›</i><span>Students & labels</span>
        </div>
      </header>

      <nav className="school-management-tabs" aria-label="School management areas">
        <button type="button" className={section === "setup" ? "active" : ""} aria-current={section === "setup" ? "page" : undefined} onClick={() => setSection("setup")}>
          <span className="school-tab-number">01</span><span><strong>Academic setup</strong><small>Academic years and schools</small></span>
        </button>
        <button type="button" className={section === "directory" ? "active" : ""} aria-current={section === "directory" ? "page" : undefined} onClick={() => setSection("directory")}>
          <span className="school-tab-number">02</span><span><strong>Sections & students</strong><small>Student directory and labels</small></span>
        </button>
      </nav>

      <div className="school-management-panel" key={section}>
        {section === "setup" ? <AcademicYearsSchoolsPage /> : <StudentsPage />}
      </div>
    </div>
  );
}
