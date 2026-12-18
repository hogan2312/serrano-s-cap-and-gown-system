import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DataTable, type DataTableColumn } from "../../components/ui/DataTable";
import { FormField } from "../../components/ui/FormField";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { Select } from "../../components/ui/Select";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Toast } from "../../components/ui/Toast";
import { usePermissions } from "../../hooks/usePermissions";
import { getSupabaseClient } from "../../lib/supabase";

type Row = { id: string; school_year_id: string; name: string; archived_at: string | null; school: string; year: string; graduation: string; studentCount: number };
type Assignment = { id: string; school_id: string; academic_year_id: string; graduation_level: string; gown_color: "BLACK" | "WHITE" | null; archived_at: string | null };
type School = { id: string; name: string; archived_at: string | null };
type Year = { id: string; name: string; archived_at: string | null };
type Section = { id: string; school_year_id: string; name: string; archived_at: string | null };

export default function SectionsDirectoryPage() {
  const client = getSupabaseClient();
  const { hasPermission, loading: permissionLoading } = usePermissions();
  const canManage = hasPermission("operations.manage") || hasPermission("system.manage_configuration");
  const [rows, setRows] = useState<Row[]>([]);
  const [assignmentOptions, setAssignmentOptions] = useState<{ id: string; label: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [schoolFilter, setSchoolFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [formName, setFormName] = useState("");
  const [formAssignment, setFormAssignment] = useState("");
  const [confirm, setConfirm] = useState<Row | null>(null);
  const [notice, setNotice] = useState<{ id: number; text: string; type: "success" | "danger" } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, s, y, sec] = await Promise.all([
        client.from("school_years").select("id,school_id,academic_year_id,graduation_level,gown_color,archived_at"),
        client.from("schools").select("id,name,archived_at"),
        client.from("academic_years").select("id,name,archived_at"),
        client.from("school_sections").select("id,school_year_id,name,archived_at").order("name"),
      ]);
      for (const result of [a, s, y, sec]) if (result.error) throw result.error;
      const assignments = (a.data ?? []) as Assignment[];
      const schools = new Map(((s.data ?? []) as School[]).map(v => [v.id, v]));
      const years = new Map(((y.data ?? []) as Year[]).map(v => [v.id, v]));
      const sections = (sec.data ?? []) as Section[];
      const activeSectionIds = sections.filter(v => !v.archived_at).map(v => v.id);
      const counts = new Map<string, number>();
      if (activeSectionIds.length) {
        const { data, error } = await client.from("school_students").select("id,school_section_id").in("school_section_id", activeSectionIds).is("archived_at", null);
        if (error) throw error;
        for (const student of data ?? []) counts.set(student.school_section_id, (counts.get(student.school_section_id) ?? 0) + 1);
      }
      const assignmentMap = new Map(assignments.map(v => [v.id, v]));
      setAssignmentOptions(assignments.flatMap(assignment => { const school = schools.get(assignment.school_id); const year = years.get(assignment.academic_year_id); return school && year && !assignment.archived_at && !school.archived_at && !year.archived_at ? [{ id: assignment.id, label: `${school.name} · ${year.name} · ${assignment.graduation_level.replaceAll("_", " ")} · ${assignment.gown_color ?? "BLACK"} gown` }] : []; }));
      setRows(sections.flatMap(section => {
        const assignment = assignmentMap.get(section.school_year_id);
        const school = assignment ? schools.get(assignment.school_id) : undefined;
        const year = assignment ? years.get(assignment.academic_year_id) : undefined;
        if (!assignment || !school || !year) return [];
        return [{ id: section.id, school_year_id: section.school_year_id, name: section.name, archived_at: section.archived_at, school: school.name, year: year.name, graduation: assignment.graduation_level, studentCount: counts.get(section.id) ?? 0 }];
      }));
    } catch (error) {
      console.error("Sections directory load failed", error);
      setNotice({ id: Date.now(), text: error instanceof Error ? error.message : "Unable to load sections.", type: "danger" });
    } finally { setLoading(false); }
  }, [client]);
  useEffect(() => { void load(); }, [load]);

  const assignments = assignmentOptions;
  const filtered = useMemo(() => rows.filter(row => (showArchived || !row.archived_at) && (schoolFilter === "all" || row.school === schoolFilter) && (yearFilter === "all" || row.year === yearFilter) && `${row.name} ${row.school} ${row.year}`.toLowerCase().includes(search.toLowerCase())), [rows, showArchived, schoolFilter, yearFilter, search]);
  const schools = [...new Set(rows.map(v => v.school))].sort();
  const years = [...new Set(rows.map(v => v.year))].sort().reverse();

  function openCreate() { setEditing(null); setFormName(""); setFormAssignment(assignments[0]?.id ?? ""); setModalOpen(true); }
  function openEdit(row: Row) { setEditing(row); setFormName(row.name); setFormAssignment(row.school_year_id); setModalOpen(true); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!canManage || !formName.trim() || !formAssignment) return;
    setBusy(true);
    try {
      const result = editing
        ? await client.from("school_sections").update({ name: formName.trim(), school_year_id: formAssignment }).eq("id", editing.id)
        : await client.from("school_sections").insert({ name: formName.trim(), school_year_id: formAssignment });
      if (result.error) throw result.error;
      setModalOpen(false); setNotice({ id: Date.now(), text: editing ? "Section updated." : "Section created.", type: "success" }); await load();
    } catch (error) { setNotice({ id: Date.now(), text: error instanceof Error ? error.message : "Unable to save section.", type: "danger" }); }
    finally { setBusy(false); }
  }
  async function archive(row: Row) {
    setBusy(true);
    try {
      const result = await client.from("school_sections").update({ archived_at: row.archived_at ? null : new Date().toISOString(), archived_by: row.archived_at ? null : (await client.auth.getUser()).data.user?.id ?? null }).eq("id", row.id);
      if (result.error) throw result.error;
      setConfirm(null); setNotice({ id: Date.now(), text: row.archived_at ? "Section restored." : "Section archived.", type: "success" }); await load();
    } catch (error) { setNotice({ id: Date.now(), text: error instanceof Error ? error.message : "Unable to update section.", type: "danger" }); }
    finally { setBusy(false); }
  }
  const columns: DataTableColumn<Row>[] = [
    { key: "section", header: "Section", render: row => <div><strong>{row.name}</strong><small className="schools-table-subtext">{row.graduation.replaceAll("_", " ")}</small></div> },
    { key: "school", header: "School", render: row => <strong>{row.school}</strong> },
    { key: "year", header: "Academic year", render: row => row.year },
    { key: "students", header: "Students", render: row => <strong>{row.studentCount}</strong> },
    { key: "status", header: "Status", render: row => row.archived_at ? <StatusBadge status="inactive">Archived</StatusBadge> : <StatusBadge status="success">Active</StatusBadge> },
    { key: "actions", header: "Actions", render: row => <div className="data-table-actions"><Button variant="outline" disabled={!canManage || busy || !!row.archived_at} onClick={() => openEdit(row)}>Edit</Button><Button variant={row.archived_at ? "outline" : "danger"} disabled={!canManage || busy} onClick={() => setConfirm(row)}>{row.archived_at ? "Restore" : "Archive"}</Button></div> },
  ];
  return <div className="page-container schools-page">
    {notice && <Toast id={notice.id} message={notice.text} type={notice.type} onDismiss={() => setNotice(null)} />}
    <header className="page-heading"><div><p className="eyebrow">SCHOOL MANAGEMENT</p><h1>Sections</h1><p>Manage classes across schools and academic years from one directory.</p></div><Button disabled={!canManage || permissionLoading || !assignments.length} onClick={openCreate}>+ Add Section</Button></header>
    <section className="schools-panel">
      <div className="schools-panel-heading"><div><h2>Section directory</h2><p>{filtered.length} matching sections</p></div><label className="schools-archive-toggle"><input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)} /> Show archived</label></div>
      <div className="schools-directory-filters"><Input aria-label="Search sections" placeholder="Search section or school…" value={search} onChange={e => setSearch(e.target.value)} /><Select aria-label="Filter by school" value={schoolFilter} onChange={e => setSchoolFilter(e.target.value)}><option value="all">All schools</option>{schools.map(v => <option key={v}>{v}</option>)}</Select><Select aria-label="Filter by academic year" value={yearFilter} onChange={e => setYearFilter(e.target.value)}><option value="all">All academic years</option>{years.map(v => <option key={v}>{v}</option>)}</Select></div>
      <DataTable<Row> rowKey={row => row.id} data={filtered} columns={columns} loading={loading} initialPageSize={10} mobileSummaryKeys={["section", "students", "status", "actions"]} emptyMessage="No sections match your filters." />
    </section>
    <Modal open={modalOpen} title={editing ? "Edit section" : "Add section"} onClose={() => setModalOpen(false)}>
      <form className="ui-form" onSubmit={save}><FormField label="School and academic year" htmlFor="section-assignment" required><Select id="section-assignment" value={formAssignment} onChange={e => setFormAssignment(e.target.value)} required><option value="">Select assignment</option>{assignments.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}</Select></FormField><FormField label="Section name" htmlFor="section-name" required><Input id="section-name" value={formName} onChange={e => setFormName(e.target.value)} placeholder="e.g. Sampaguita" required maxLength={100} /></FormField><div className="ui-modal__actions"><Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit" loading={busy} disabled={!canManage || !formName.trim() || !formAssignment}>{editing ? "Save changes" : "Create section"}</Button></div></form>
    </Modal>
    <ConfirmDialog open={!!confirm} title={confirm?.archived_at ? "Restore section?" : "Archive section?"} message={confirm?.archived_at ? `Restore ${confirm.name}?` : `Archive ${confirm?.name}? Student records will be retained.`} confirmLabel={confirm?.archived_at ? "Restore" : "Archive"} variant={confirm?.archived_at ? "primary" : "danger"} loading={busy} onCancel={() => setConfirm(null)} onConfirm={() => confirm && void archive(confirm)} />
  </div>;
}
