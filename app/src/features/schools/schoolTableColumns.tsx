import type { DataTableColumn } from "../../components/ui/DataTable";
import { Button } from "../../components/ui/Button";
import { StatusBadge } from "../../components/ui/StatusBadge";
import type { SchoolYear } from "./schools.types";

type SchoolTableColumnOptions = {
  canManage: boolean;
  busy: boolean;
  onOpen: (row: SchoolYear) => void | Promise<void>;
  onEdit: (row: SchoolYear) => void;
  onArchive: (row: SchoolYear, restore: boolean) => void | Promise<void>;
};

/** School directory columns and row actions, separated from page state and data loading. */
export function createSchoolTableColumns({
  canManage,
  busy,
  onOpen,
  onEdit,
  onArchive,
}: SchoolTableColumnOptions): DataTableColumn<SchoolYear>[] {
  return [
    {
      key: "school",
      header: "School",
      render: (row) => (
        <div>
          <button type="button" className="scag-school-table-link" onClick={() => void onOpen(row)}>
            {row.school.name}
          </button>
          <small className="schools-table-subtext">
            {row.graduation_level === "GRADE_6" ? "Grade 6" : row.graduation_level === "GRADE_12" ? "Grade 12" : "Kinder"} · {row.school.address || "No address provided"}
          </small>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      render: (row) => (
        <div>
          {row.school.contact_person || "—"}
          <small className="schools-table-subtext">{row.school.contact_number || "No contact number"}</small>
        </div>
      ),
    },
    {
      key: "classification",
      header: "Gown",
      render: (row) => (
        <StatusBadge status={row.gown_classification === "OLD" ? "warning" : row.gown_classification === "ANY" ? "success" : "info"}>
          {`${row.gown_classification} · ${row.gown_color ?? "BLACK"}`}
        </StatusBadge>
      ),
    },
    {
      key: "rental_price",
      header: "Rental price",
      render: (row) => (
        <strong>
          {row.rental_price == null
            ? "Not set"
            : `₱${Number(row.rental_price).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
        </strong>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <div className="data-table-actions">
          <Button
            variant="outline"
            disabled={!canManage || busy || Boolean(row.archived_at || row.school.archived_at)}
            onClick={() => onEdit(row)}
          >
            Edit
          </Button>
          <Button
            variant={row.school.archived_at ? "outline" : "danger"}
            disabled={!canManage || busy}
            onClick={() => void onArchive(row, Boolean(row.school.archived_at))}
          >
            {row.school.archived_at ? "Restore" : "Archive"}
          </Button>
        </div>
      ),
    },
  ];
}
