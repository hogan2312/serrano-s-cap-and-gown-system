import { MobileFilters } from "../../components/ui/MobileFilters";
import { useIsCompact } from "../../hooks/useIsCompact";
import { SearchField } from "../../components/ui/useList";
import { Modal } from "../../components/ui/Modal";
import { AnimatedTabs } from "../../components/ui/AnimatedTabs";
import { useEffect, useMemo, useState } from "react";
import { Button } from "../../components/ui/Button";
import { PageSkeleton } from "../../components/ui/AsyncState";
import { db, useRows, useCurrentUser, loadSchoolYearOptions, PageHead, SelectInput, Table, Notice, type Row } from "./OperationsShared";
import { CalendarDialogs } from "./calendar/CalendarDialogs";
import { dateKey, startOfMonth, displayDate, buildMonthDays } from "./calendar/calendar.utils";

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
  const [viewing, setViewing] = useState<Row | null>(null);
  const [eventSearch, setEventSearch] = useState("");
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
  const compact = useIsCompact();
  const upcoming = [...(eventsByDay[todayKey] || []), ...incomingWeek];
  const monthLabel = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const days = useMemo(() => buildMonthDays(month), [month]);
  const schoolFor = (id: string) => years.find((y) => String(y.id) === String(id))?.schools?.name || "School";
  const typeFor = (id: string) => types.rows.find((t) => String(t.id) === String(id))?.name || "Event";
  const needle = eventSearch.trim().toLocaleLowerCase();
  const tableEvents = visibleEvents.filter((ev) => !needle || [ev.title, schoolFor(ev.school_academic_year_id), typeFor(ev.event_type_id), ev.remarks, displayDate(ev.event_date)].join(" ").toLocaleLowerCase().includes(needle)).sort((a, b) => String(b.event_date).localeCompare(String(a.event_date)));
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
    <AnimatedTabs label="Calendar views" value={tab} onChange={setTab} tabs={[{ id: "events", label: "Calendar" }, { id: "table", label: "Events table" }, { id: "types", label: "Event types" }]} />
    {(tab === "events" || tab === "table") && <div className="calendar-filter-bar" aria-label="Filter calendar events">
      <MobileFilters activeCount={[schoolFilter, typeFilter].filter((value) => value !== "all").length}>
      <label><span>School</span><SelectInput value={schoolFilter} onChange={(e) => setSchoolFilter(e.target.value)}><option value="all">All current-year schools</option>{currentYearSchools.map((school) => <option key={school.id} value={school.id}>{school.schools?.name || "School"}</option>)}</SelectInput></label>
      <label><span>Event type</span><SelectInput value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}><option value="all">All event types</option>{types.rows.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</SelectInput></label>
      {(schoolFilter !== "all" || typeFilter !== "all") && <Button type="button" variant="outline" onClick={() => { setSchoolFilter("all"); setTypeFilter("all"); }}>Clear filters</Button>}
      </MobileFilters>
      <span className="calendar-filter-count">Showing {visibleEvents.length} of {events.rows.length} events</span>
    </div>}
    {error && <Notice>{error}</Notice>}
    {tab === "events" && !compact && <section className="calendar-overview-grid">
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
    {tab === "events" && compact && <div className="calendar-overview-card calendar-upcoming">
      <div className="calendar-overview-heading"><h3>Next 7 days</h3><span>{upcoming.length}</span></div>
      {upcoming.slice(0, 3).map((ev) => <button type="button" className="calendar-overview-row" key={ev.id} onClick={() => openDay(new Date(`${ev.event_date}T12:00:00`))}><strong>{ev.title}</strong><small>{ev.event_date === todayKey ? "Today" : displayDate(ev.event_date)}</small></button>)}
      {upcoming.length > 3 && <button type="button" className="calendar-overview-view-more" onClick={() => setTab("table")}>See all events</button>}
      {!upcoming.length && <p className="calendar-overview-empty">Nothing scheduled this week.</p>}
    </div>}
    {tab === "table" && <><div className="calendar-type-toolbar"><h3>Events</h3><span>{tableEvents.length} shown</span></div><SearchField value={eventSearch} onChange={setEventSearch} label="Search events" /><Table key={eventSearch} headers={["Date", "Event", "School", "Event type", "Remarks", "Action"]} renderMobile={(index) => { const ev = tableEvents[index]; return <article className="event-row" key={ev.id}><div><strong>{ev.title}</strong><time dateTime={ev.event_date}>{displayDate(ev.event_date)}</time></div><Button variant="outline" aria-label={`View ${ev.title}`} onClick={() => setViewing(ev)}>View</Button></article>; }}>{tableEvents.map((ev) => <tr key={ev.id}><td>{displayDate(ev.event_date)}</td><td><strong>{ev.title}</strong></td><td>{schoolFor(ev.school_academic_year_id)}</td><td>{typeFor(ev.event_type_id)}</td><td>{ev.remarks || "—"}</td><td><Button className="calendar-small-action" variant="outline" onClick={() => { setSelectedDate(ev.event_date); openEditEvent(ev); }}>Edit</Button></td></tr>)}</Table></>}

    {tab === "types" && <><div className="calendar-type-toolbar"><h3>Manage event types</h3><Button onClick={() => { setEditingTypeId(null); setF({ name: "" }); setModal("type"); }}>＋ Add event type</Button></div><div className="event-types"><table><thead><tr><th>Event type</th><th><span className="ui-state__sr-only">Action</span></th></tr></thead><tbody>{types.rows.map((t) => <tr key={t.id}><td>{t.name}</td><td><Button className="calendar-small-action" variant="outline" onClick={() => { setEditingTypeId(String(t.id)); setF({ name: t.name }); setError(""); setModal("type"); }}>Edit</Button></td></tr>)}{!types.rows.length && <tr><td colSpan={2}>No event types yet.</td></tr>}</tbody></table></div></>}

    <Modal open={Boolean(viewing)} title={viewing?.title ?? "Event"} onClose={() => setViewing(null)}>
      {viewing && <>
        <dl className="event-details">
          <div><dt>Date</dt><dd>{displayDate(viewing.event_date)}</dd></div>
          <div><dt>School</dt><dd>{schoolFor(viewing.school_academic_year_id)}</dd></div>
          <div><dt>Event type</dt><dd>{typeFor(viewing.event_type_id)}</dd></div>
          <div><dt>Remarks</dt><dd>{viewing.remarks || "—"}</dd></div>
        </dl>
        <div className="ui-modal__actions">
          <Button type="button" variant="outline" onClick={() => setViewing(null)}>Close</Button>
          <Button type="button" onClick={() => { setSelectedDate(viewing.event_date); openEditEvent(viewing); setViewing(null); }}>Edit event</Button>
        </div>
      </>}
    </Modal>
    <CalendarDialogs
      modal={modal}
      busy={busy}
      onModalChange={setModal}
      incomingWeek={incomingWeek}
      todayKey={todayKey}
      weekEndKey={weekEndKey}
      selectedDate={selectedDate}
      selectedEvents={selectedEvents}
      schoolFor={schoolFor}
      typeFor={typeFor}
      onOpenDay={openDay}
      onOpenEvent={openEvent}
      onOpenEditEvent={openEditEvent}
      editingEventId={editingEventId}
      editingTypeId={editingTypeId}
      form={f}
      onFieldChange={set}
      generatedTitle={generatedTitle}
      currentYearSchools={currentYearSchools}
      eventTypes={types.rows}
      error={error}
      onSave={() => void save()}
      onCloseType={() => { setModal(""); setEditingTypeId(null); }}
    />
  </section>;
}
