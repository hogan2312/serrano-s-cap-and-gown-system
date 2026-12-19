import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../components/ui/Button";
import { PageSkeleton } from "../../components/ui/AsyncState";
import { db, useRows, useCurrentUser, loadSchoolYearOptions, PageHead, Field, TextInput, SelectInput, Table, Notice, type Row } from "./OperationsShared";

const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const displayDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });

export function CalendarPage() {
  const userId = useCurrentUser();
  const events = useRows("calendar_events", "*", "event_date");
  const types = useRows("calendar_event_types");
  const [years, setYears] = useState<Row[]>([]);
  const [tab, setTab] = useState("events");
  const [schoolFilter, setSchoolFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [modal, setModal] = useState<"day" | "event" | "type" | "week" | "">("");
  const [selectedDate, setSelectedDate] = useState(dateKey(new Date()));
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [f, setF] = useState<Row>({});
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [referenceError, setReferenceError] = useState("");
  const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => { let active = true; void loadSchoolYearOptions().then((y) => { if (active) { setYears(y.rows); setReferenceError(y.error || ""); } }); return () => { active = false; }; }, []);
  useEffect(() => {
    if (!modal) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) setModal(modal === "event" ? "day" : ""); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = oldOverflow; window.removeEventListener("keydown", onKey); };
  }, [modal, busy]);

  const refresh = () => Promise.all([events.refresh(), types.refresh()]);
  const currentYearSchools = useMemo(() => years.filter((row) =>
    row.academic_years?.is_current === true && !row.academic_years?.archived_at
  ), [years]);
  const currentSchoolIds = useMemo(() => new Set(currentYearSchools.map((row) => String(row.id))), [currentYearSchools]);
  const visibleEvents = useMemo(() => events.rows.filter((event) =>
    currentSchoolIds.has(String(event.school_academic_year_id)) &&
    (schoolFilter === "all" || String(event.school_academic_year_id) === schoolFilter) &&
    (typeFilter === "all" || String(event.event_type_id) === typeFilter)
  ), [events.rows, currentSchoolIds, schoolFilter, typeFilter]);
  const eventsByDay = useMemo(() => {
    const grouped: Record<string, Row[]> = {};
    visibleEvents.forEach((event) => { if (event.event_date) (grouped[event.event_date] ||= []).push(event); });
    Object.values(grouped).forEach((list) => list.sort((a, b) => String(a.title).localeCompare(String(b.title))));
    return grouped;
  }, [visibleEvents]);
  const selectedEvents = eventsByDay[selectedDate] || [];
  const todayKey = dateKey(new Date());
  const weekEndKey = dateKey(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + 7));
  const incomingWeek = useMemo(() => visibleEvents
    .filter((ev) => ev.event_date > todayKey && ev.event_date <= weekEndKey)
    .sort((a, b) => String(a.event_date).localeCompare(String(b.event_date)) || String(a.title).localeCompare(String(b.title))),
    [visibleEvents, todayKey, weekEndKey]);
  const monthLabel = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const days = useMemo(() => {
    const first = startOfMonth(month); const offset = (first.getDay() + 6) % 7;
    const from = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
    return Array.from({ length: 42 }, (_, i) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + i));
  }, [month]);
  const schoolFor = (id: string) => years.find((y) => String(y.id) === String(id))?.schools?.name || "School";
  const typeFor = (id: string) => types.rows.find((t) => String(t.id) === String(id))?.name || "Event";
  const openDay = (date: Date) => { setSelectedDate(dateKey(date)); setModal("day"); setError(""); };
  const openEvent = () => { setEditingEventId(null); setF({ event_date: selectedDate, school_academic_year_id: "", event_type_id: "", remarks: "" }); setError(""); setModal("event"); };
  const openEditEvent = (event: Row) => {
    const assignment = years.find((row) => String(row.id) === String(event.school_academic_year_id));
    setEditingEventId(String(event.id));
    setF({ event_date: event.event_date, school_academic_year_id: assignment?.academic_years?.is_current ? (event.school_academic_year_id || "") : "", event_type_id: event.event_type_id || "", remarks: event.remarks || "" });
    setError(""); setModal("event");
  };
  const generatedTitle = `${schoolFor(f.school_academic_year_id)} - ${typeFor(f.event_type_id)}`;

  if (events.loading || types.loading) return <div className="page-container ops-page calendar-page"><PageSkeleton variant="calendar" label="Loading calendar events" /></div>;

  async function save() {
    setBusy(true); setError("");
    try {
      const c = db();
      if (modal === "type") {
        const result = editingTypeId
          ? await c.from("calendar_event_types").update({ name: f.name }).eq("id", editingTypeId)
          : await c.from("calendar_event_types").insert({ name: f.name, is_system: false, created_by: userId });
        if (result.error) throw result.error;
      } else {
        const payload = {
          school_academic_year_id: f.school_academic_year_id, event_type_id: f.event_type_id,
          title: generatedTitle, event_date: f.event_date,
          remarks: f.remarks || null,
        };
        const result = editingEventId
          ? await c.from("calendar_events").update(payload).eq("id", editingEventId)
          : await c.from("calendar_events").insert({ ...payload, created_by: userId });
        if (result.error) throw result.error;
      }
      const savedDate = f.event_date || selectedDate;
      await refresh();
      if (modal === "type") { setModal(""); setEditingTypeId(null); }
      else { setSelectedDate(savedDate); setModal("day"); }
      setEditingEventId(null); setF({});
    } catch (e: any) { setError(e.message || "Unable to save event."); }
    finally { setBusy(false); }
  }

  return <section className="page-container ops-page calendar-page">
    {referenceError && <Notice>{`Reference data: ${referenceError}`}</Notice>}
    <PageHead title="Calendar" subtitle="Plan graduations and important school activities." />
    <div className="ops-tabs"><button className={tab === "events" ? "active" : ""} onClick={() => setTab("events")}>Calendar</button><button className={tab === "table" ? "active" : ""} onClick={() => setTab("table")}>Events table</button><button className={tab === "types" ? "active" : ""} onClick={() => setTab("types")}>Event types</button></div>
    {(tab === "events" || tab === "table") && <div className="calendar-filter-bar" aria-label="Filter calendar events">
      <label><span>School</span><SelectInput value={schoolFilter} onChange={(e) => setSchoolFilter(e.target.value)}><option value="all">All current-year schools</option>{currentYearSchools.map((school) => <option key={school.id} value={school.id}>{school.schools?.name || "School"}</option>)}</SelectInput></label>
      <label><span>Event type</span><SelectInput value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}><option value="all">All event types</option>{types.rows.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</SelectInput></label>
      {(schoolFilter !== "all" || typeFilter !== "all") && <Button type="button" variant="outline" onClick={() => { setSchoolFilter("all"); setTypeFilter("all"); }}>Clear filters</Button>}
      <span className="calendar-filter-count">Showing {visibleEvents.length} of {events.rows.length} events</span>
    </div>}
    {error && <Notice>{error}</Notice>}
    {tab === "events" && <section className="calendar-overview-grid">
      <div className="calendar-overview-card"><div className="calendar-overview-heading"><h3>Events today</h3><span>{(eventsByDay[dateKey(new Date())] || []).length}</span></div>
        {(eventsByDay[dateKey(new Date())] || []).length ? (eventsByDay[dateKey(new Date())] || []).map((ev) => <button type="button" className="calendar-overview-row" key={ev.id} onClick={() => openDay(new Date(`${ev.event_date}T12:00:00`))}><strong>{ev.title}</strong><small>{typeFor(ev.event_type_id)}</small></button>) : <p className="calendar-overview-empty">No events scheduled today.</p>}
      </div>
      <div className="calendar-overview-card"><div className="calendar-overview-heading"><h3>Incoming events · Next 7 days</h3><span>{incomingWeek.length}</span></div>
        {incomingWeek.length ? <>{incomingWeek.slice(0, 3).map((ev) => <button type="button" className="calendar-overview-row" key={ev.id} onClick={() => openDay(new Date(`${ev.event_date}T12:00:00`))}><strong>{ev.title}</strong><small>{displayDate(ev.event_date)}</small></button>)}{incomingWeek.length > 3 && <button type="button" className="calendar-overview-view-more" onClick={() => setModal("week")}>View more ({incomingWeek.length - 3})</button>}</> : <p className="calendar-overview-empty">No incoming events in the next 7 days.</p>}
      </div>
    </section>}
    {tab === "events" && <div className="calendar-main calendar-main--full">
      <div className="calendar-toolbar"><div><h2>{monthLabel}</h2><p>Select a date to view or add its events.</p></div><div className="calendar-nav"><Button variant="outline" onClick={() => setMonth(startOfMonth(new Date()))}>Today</Button><Button variant="outline" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</Button><Button variant="outline" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</Button></div></div>
      <div className="calendar-grid" role="grid" aria-label={monthLabel}>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div className="calendar-weekday" key={d}>{d}</div>)}
        {days.map((day) => { const key = dateKey(day); const list = eventsByDay[key] || []; const inMonth = day.getMonth() === month.getMonth(); return <button type="button" key={key} className={`calendar-day${inMonth ? "" : " outside"}${key === dateKey(new Date()) ? " today" : ""}`} onClick={() => openDay(day)} aria-label={`${displayDate(key)}, ${list.length} events`}>
          <span className="calendar-day-number">{day.getDate()}</span><span className="calendar-day-events">{list.slice(0, 2).map((ev) => <span className="calendar-event-chip" key={ev.id}><b>{schoolFor(ev.school_academic_year_id)}</b><small>{typeFor(ev.event_type_id)}</small></span>)}{list.length > 2 && <small className="calendar-more">+{list.length - 2} more</small>}</span>
        </button>; })}
      </div>
    </div>}
    {tab === "table" && <><div className="calendar-type-toolbar"><h3>Events</h3><span>{visibleEvents.length} shown</span></div><Table headers={["Date", "Event", "School", "Event type", "Remarks", "Action"]}>{[...visibleEvents].sort((a,b) => String(b.event_date).localeCompare(String(a.event_date))).map((ev) => <tr key={ev.id}><td>{displayDate(ev.event_date)}</td><td><strong>{ev.title}</strong></td><td>{schoolFor(ev.school_academic_year_id)}</td><td>{typeFor(ev.event_type_id)}</td><td>{ev.remarks || "—"}</td><td><Button className="calendar-small-action" variant="outline" onClick={() => { setSelectedDate(ev.event_date); openEditEvent(ev); }}>Edit</Button></td></tr>)}</Table></>}

    {tab === "types" && <><div className="calendar-type-toolbar"><h3>Manage event types</h3><Button onClick={() => { setEditingTypeId(null); setF({ name: "" }); setModal("type"); }}>＋ Add event type</Button></div><Table headers={["Event type", "Action"]}>{types.rows.map((t) => <tr key={t.id}><td>{t.name}</td><td><Button className="calendar-small-action" variant="outline" onClick={() => { setEditingTypeId(String(t.id)); setF({ name: t.name }); setError(""); setModal("type"); }}>Edit</Button></td></tr>)}</Table></>}

    {modal && createPortal(<div className="scag-calendar-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) setModal(modal === "event" ? "day" : ""); }}>
      {modal === "week" && <section className="scag-calendar-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-week-title">
        <header className="scag-calendar-dialog-head"><div><span className="calendar-form-kicker">UPCOMING SCHEDULE</span><h2 id="calendar-week-title">Incoming events</h2><p>{displayDate(todayKey)} – {displayDate(weekEndKey)} · {incomingWeek.length} {incomingWeek.length === 1 ? "event" : "events"}</p></div><button type="button" className="scag-calendar-close" aria-label="Close" onClick={() => setModal("")}>×</button></header>
        <div className="scag-calendar-event-list">{incomingWeek.length ? incomingWeek.map((ev) => <button type="button" className="calendar-week-event-row" key={ev.id} onClick={() => openDay(new Date(`${ev.event_date}T12:00:00`))}><span className="calendar-week-event-date">{new Date(`${ev.event_date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", weekday: "short" })}</span><span className="calendar-week-event-copy"><strong>{ev.title}</strong><small>{schoolFor(ev.school_academic_year_id)} · {typeFor(ev.event_type_id)}</small></span><span className="calendar-week-event-arrow">›</span></button>) : <div className="scag-calendar-empty">No incoming events in the next 7 days.</div>}</div>
        <footer className="scag-calendar-dialog-actions"><Button variant="outline" onClick={() => setModal("")}>Close</Button></footer>
      </section>}
      {modal === "day" && <section className="scag-calendar-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-day-title">
        <header className="scag-calendar-dialog-head"><div><span className="calendar-form-kicker">DAILY SCHEDULE</span><h2 id="calendar-day-title">{displayDate(selectedDate)}</h2><p>{selectedEvents.length} {selectedEvents.length === 1 ? "event" : "events"} scheduled</p></div><button type="button" className="scag-calendar-close" aria-label="Close" onClick={() => setModal("")}>×</button></header>
        <div className="scag-calendar-event-list">{selectedEvents.length ? selectedEvents.map((ev) => <article className="scag-calendar-event-item" key={ev.id}><strong>{ev.title}</strong><span>{schoolFor(ev.school_academic_year_id)} · {typeFor(ev.event_type_id)}</span>{ev.remarks && <p>{ev.remarks}</p>}<div className="scag-calendar-event-actions"><Button type="button" variant="outline" onClick={() => openEditEvent(ev)}>Edit event</Button></div></article>) : <div className="scag-calendar-empty">No events scheduled for this date.</div>}</div>
        <footer className="scag-calendar-dialog-actions"><Button variant="outline" onClick={() => setModal("")}>Close</Button><Button onClick={openEvent}>＋ Add event</Button></footer>
      </section>}
      {modal === "event" && <form className="scag-calendar-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-event-title" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <header className="scag-calendar-dialog-head"><div><span className="calendar-form-kicker">{editingEventId ? "UPDATE SCHOOL EVENT" : "NEW SCHOOL EVENT"}</span><h2 id="calendar-event-title">{editingEventId ? "Edit event" : "Add event"}</h2><p>{displayDate(f.event_date || selectedDate)}</p></div><button type="button" className="scag-calendar-close" aria-label="Close" onClick={() => setModal("day")}>×</button></header>
        <div className="scag-calendar-fields"><Field label="Date"><TextInput type="date" required value={f.event_date || selectedDate} onChange={(e) => set("event_date", e.target.value)} /></Field>
          <Field label="Registered school (current academic year)"><SelectInput required value={f.school_academic_year_id || ""} onChange={(e) => set("school_academic_year_id", e.target.value)}><option value="">Select registered school</option>{currentYearSchools.map((y) => <option key={y.id} value={y.id}>{y.schools?.name}</option>)}</SelectInput></Field>
          <Field label="Event type"><SelectInput required value={f.event_type_id || ""} onChange={(e) => set("event_type_id", e.target.value)}><option value="">Select event type</option>{types.rows.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</SelectInput></Field>
          <div className="scag-calendar-title-preview"><span>Event title preview</span><strong>{f.school_academic_year_id && f.event_type_id ? generatedTitle : "Select a school and event type"}</strong></div>
          <Field label="Remarks (optional)"><TextInput value={f.remarks || ""} onChange={(e) => set("remarks", e.target.value)} placeholder="Add useful notes" /></Field>
          {error && <Notice>{error}</Notice>}
        </div>
        <footer className="scag-calendar-dialog-actions"><Button type="button" variant="outline" onClick={() => setModal("day")}>Back</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : editingEventId ? "Update event" : "Save event"}</Button></footer>
      </form>}
      {modal === "type" && <form className="scag-calendar-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-type-title" onSubmit={(e) => { e.preventDefault(); void save(); }}><header className="scag-calendar-dialog-head"><div><span className="calendar-form-kicker">CALENDAR SETTINGS</span><h2 id="calendar-type-title">{editingTypeId ? "Edit event type" : "Add event type"}</h2></div><button type="button" className="scag-calendar-close" aria-label="Close" onClick={() => { setModal(""); setEditingTypeId(null); }}>×</button></header><Field label="Event type name"><TextInput required autoFocus value={f.name || ""} onChange={(e) => set("name", e.target.value)} /></Field>{error && <Notice>{error}</Notice>}<footer className="scag-calendar-dialog-actions"><Button type="button" variant="outline" onClick={() => { setModal(""); setEditingTypeId(null); }}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : editingTypeId ? "Update type" : "Save type"}</Button></footer></form>}
    </div>, document.body)}
  </section>;
}
