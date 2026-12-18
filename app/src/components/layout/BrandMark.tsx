import emblem from "../../assets/serranos-emblem.webp";

export function BrandMark() {
  return (
    <div className="app-brand" aria-label="Serrano’s Cap and Gown Management System">
      <img className="app-brand__mark" src={emblem} alt="" aria-hidden="true" />
      <span className="app-brand__words">
        <strong>Serrano’s</strong>
        <small>Cap &amp; Gown Management</small>
      </span>
    </div>
  );
}
