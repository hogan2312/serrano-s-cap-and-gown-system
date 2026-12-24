import { createPortal } from "react-dom";
import { Button } from "../../../components/ui/Button";
import { Field, Notice, SelectInput, TextInput, type Row } from "../OperationsShared";
import { displayDate } from "./calendar.utils";

type CalendarModal = "day" | "event" | "type" | "week" | "";
type CalendarDialogsProps = {
  modal: CalendarModal;
  busy: boolean;
  onModalChange: (modal: CalendarModal) => void;
  incomingWeek: Row[];
  todayKey: string;
  weekEndKey: string;
  selectedDate: string;
  selectedEvents: Row[];
  schoolFor: (id: string) => string;
  typeFor: (id: string) => string;
  onOpenDay: (date: Date) => void;
  onOpenEvent: () => void;
  onOpenEditEvent: (event: Row) => void;
  editingEventId: string | null;
  editingTypeId: string | null;
  form: Row;
  onFieldChange: (key: string, value: unknown) => void;
  generatedTitle: string;
  currentYearSchools: Row[];
  eventTypes: Row[];
  error: string;
  onSave: () => void;
  onCloseType: () => void;
};

/** Calendar's portal-based day, week, event, and event-type dialogs. */
export function CalendarDialogs({
  modal, busy, onModalChange, incomingWeek, todayKey, weekEndKey,
  selectedDate, selectedEvents, schoolFor, typeFor, onOpenDay, onOpenEvent,
  onOpenEditEvent, editingEventId, editingTypeId, form, onFieldChange,
  generatedTitle, currentYearSchools, eventTypes, error, onSave, onCloseType,
}: CalendarDialogsProps) {
  if (!modal) return null;

  return createPortal(
    <div
      className="scag-calendar-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onModalChange(modal === "event" ? "day" : "");
        }
      }}
    >
      {modal === "week" && (
        <section className="scag-calendar-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-week-title">
          <header className="scag-calendar-dialog-head">
            <div>
              <span className="calendar-form-kicker">UPCOMING SCHEDULE</span>
              <h2 id="calendar-week-title">Incoming events</h2>
              <p>{displayDate(todayKey)} – {displayDate(weekEndKey)} · {incomingWeek.length} {incomingWeek.length === 1 ? "event" : "events"}</p>
            </div>
            <button type="button" className="scag-calendar-close" aria-label="Close" onClick={() => onModalChange("")}>×</button>
          </header>
          <div className="scag-calendar-event-list">
            {incomingWeek.length ? incomingWeek.map((event) => (
              <button type="button" className="calendar-week-event-row" key={event.id} onClick={() => onOpenDay(new Date(`${event.event_date}T12:00:00`))}>
                <span className="calendar-week-event-date">{new Date(`${event.event_date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", weekday: "short" })}</span>
                <span className="calendar-week-event-copy"><strong>{event.title}</strong><small>{schoolFor(event.school_academic_year_id)} · {typeFor(event.event_type_id)}</small></span>
                <span className="calendar-week-event-arrow">›</span>
              </button>
            )) : <div className="scag-calendar-empty">No incoming events in the next 7 days.</div>}
          </div>
          <footer className="scag-calendar-dialog-actions"><Button variant="outline" onClick={() => onModalChange("")}>Close</Button></footer>
        </section>
      )}

      {modal === "day" && (
        <section className="scag-calendar-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-day-title">
          <header className="scag-calendar-dialog-head">
            <div><span className="calendar-form-kicker">DAILY SCHEDULE</span><h2 id="calendar-day-title">{displayDate(selectedDate)}</h2><p>{selectedEvents.length} {selectedEvents.length === 1 ? "event" : "events"} scheduled</p></div>
            <button type="button" className="scag-calendar-close" aria-label="Close" onClick={() => onModalChange("")}>×</button>
          </header>
          <div className="scag-calendar-event-list">
            {selectedEvents.length ? selectedEvents.map((event) => (
              <article className="scag-calendar-event-item" key={event.id}>
                <strong>{event.title}</strong><span>{schoolFor(event.school_academic_year_id)} · {typeFor(event.event_type_id)}</span>
                {event.remarks && <p>{event.remarks}</p>}
                <div className="scag-calendar-event-actions"><Button type="button" variant="outline" onClick={() => onOpenEditEvent(event)}>Edit event</Button></div>
              </article>
            )) : <div className="scag-calendar-empty">No events scheduled for this date.</div>}
          </div>
          <footer className="scag-calendar-dialog-actions"><Button variant="outline" onClick={() => onModalChange("")}>Close</Button><Button onClick={onOpenEvent}>＋ Add event</Button></footer>
        </section>
      )}

      {modal === "event" && (
        <form className="scag-calendar-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-event-title" onSubmit={(event) => { event.preventDefault(); onSave(); }}>
          <header className="scag-calendar-dialog-head">
            <div><span className="calendar-form-kicker">{editingEventId ? "UPDATE SCHOOL EVENT" : "NEW SCHOOL EVENT"}</span><h2 id="calendar-event-title">{editingEventId ? "Edit event" : "Add event"}</h2><p>{displayDate(form.event_date || selectedDate)}</p></div>
            <button type="button" className="scag-calendar-close" aria-label="Close" onClick={() => onModalChange("day")}>×</button>
          </header>
          <div className="scag-calendar-fields">
            <Field label="Date"><TextInput type="date" required value={form.event_date || selectedDate} onChange={(event) => onFieldChange("event_date", event.target.value)} /></Field>
            <Field label="Registered school (current academic year)"><SelectInput required value={form.school_academic_year_id || ""} onChange={(event) => onFieldChange("school_academic_year_id", event.target.value)}><option value="">Select registered school</option>{currentYearSchools.map((school) => <option key={school.id} value={school.id}>{school.schools?.name}</option>)}</SelectInput></Field>
            <Field label="Event type"><SelectInput required value={form.event_type_id || ""} onChange={(event) => onFieldChange("event_type_id", event.target.value)}><option value="">Select event type</option>{eventTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</SelectInput></Field>
            <div className="scag-calendar-title-preview"><span>Event title preview</span><strong>{form.school_academic_year_id && form.event_type_id ? generatedTitle : "Select a school and event type"}</strong></div>
            <Field label="Remarks (optional)"><TextInput value={form.remarks || ""} onChange={(event) => onFieldChange("remarks", event.target.value)} placeholder="Add useful notes" /></Field>
            {error && <Notice>{error}</Notice>}
          </div>
          <footer className="scag-calendar-dialog-actions"><Button type="button" variant="outline" onClick={() => onModalChange("day")}>Back</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : editingEventId ? "Update event" : "Save event"}</Button></footer>
        </form>
      )}

      {modal === "type" && (
        <form className="scag-calendar-dialog" role="dialog" aria-modal="true" aria-labelledby="calendar-type-title" onSubmit={(event) => { event.preventDefault(); onSave(); }}>
          <header className="scag-calendar-dialog-head"><div><span className="calendar-form-kicker">CALENDAR SETTINGS</span><h2 id="calendar-type-title">{editingTypeId ? "Edit event type" : "Add event type"}</h2></div><button type="button" className="scag-calendar-close" aria-label="Close" onClick={onCloseType}>×</button></header>
          <Field label="Event type name"><TextInput required autoFocus value={form.name || ""} onChange={(event) => onFieldChange("name", event.target.value)} /></Field>
          {error && <Notice>{error}</Notice>}
          <footer className="scag-calendar-dialog-actions"><Button type="button" variant="outline" onClick={onCloseType}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : editingTypeId ? "Update type" : "Save type"}</Button></footer>
        </form>
      )}
    </div>,
    document.body,
  );
}
