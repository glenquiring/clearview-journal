// Path: src/components/BookTime.tsx   Change type: NEW
// Books a day and time to work on a saved task. A booking is a planned block, the
// same record an appointment uses, so it shows in the schedule. It saves at once.

import { CalendarClock, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { combine, fmtClock, fmtDuration, fmtLongDate, fmtShortDate, isoToLocalDate, isoToTimeInput, localDateStr } from "../lib/dates";
import { blockMinutes, blocksOf, clashes } from "../lib/ledger";
import { Span, useLedger } from "../lib/store";
import { Commitment, TimeBlock } from "../lib/types";

export interface BookingDraft {
  date: string;
  start: string;
  end: string;
}

/** The span a draft describes, or what is wrong with it. */
export function readBooking(d: BookingDraft, now: Date = new Date()): { span: Span } | { problem: string } {
  if (!d.date || !d.start || !d.end) return { problem: "Pick a date, start and end time." };
  const span = { start: combine(d.date, d.start), end: combine(d.date, d.end) };
  if (!(span.end > span.start)) return { problem: "The end time must be after the start time." };
  if (span.end <= now) return { problem: "That time has already passed. To record time you already spent, use “Add more time” under Time recorded." };
  return { span };
}

/** Date, start and end, with a note when the time overlaps something already in the schedule. */
export function BookingFields({ value, onChange, taskId }: { value: BookingDraft; onChange: (d: BookingDraft) => void; taskId?: string }) {
  const { commitments, blocks } = useLedger();
  const read = readBooking(value);
  const over = "span" in read ? clashes(commitments, blocks, read.span, taskId) : [];
  return (
    <div className="field-row tight">
      <label className="field full">
        <span>Day to work on it</span>
        <input type="date" value={value.date} onChange={(e) => onChange({ ...value, date: e.target.value })} />
      </label>
      <label className="field half">
        <span>Start</span>
        <input type="time" value={value.start} onChange={(e) => onChange({ ...value, start: e.target.value })} />
      </label>
      <label className="field half">
        <span>End</span>
        <input type="time" value={value.end} onChange={(e) => onChange({ ...value, end: e.target.value })} />
      </label>
      {over.length > 0 && (
        <p className="field-warning" role="status">
          Overlaps {over.slice(0, 2).map((o) => `${o.commitment.title} (${fmtClock(o.block.starts_at)})`).join(" and ")}
          {over.length > 2 ? ` and ${over.length - 2} more` : ""}. You can still book it.
        </p>
      )}
    </div>
  );
}

export default function BookTime({ task, defaults }: { task: Commitment; defaults: { start: string; end: string } }) {
  const ledger = useLedger();
  const today = localDateStr();
  const booked = blocksOf(ledger.blocks, task.id, "planned");
  const fresh = (): BookingDraft => ({ date: task.due_date && task.due_date > today ? task.due_date : today, ...defaults });
  /** The booking being written: "new", or the id of the one being changed. */
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<BookingDraft>(fresh);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = (id: string, from: BookingDraft) => {
    setDraft(from);
    setProblem(null);
    setOpen(id);
  };
  const save = async () => {
    const read = readBooking(draft);
    if ("problem" in read) return setProblem(read.problem);
    if (busy || !open) return;
    setBusy(true);
    const ok = open === "new" ? await ledger.bookTime(task.id, read.span) : await ledger.updateBlock(open, read.span);
    setBusy(false);
    if (ok) setOpen(null);
  };
  const passed = (b: TimeBlock) => new Date(b.ends_at as string) <= new Date();

  const form = (
    <div className="time-edit">
      <BookingFields value={draft} onChange={(d) => { setDraft(d); setProblem(null); }} taskId={task.id} />
      {problem && <p className="form-error" role="alert">{problem}</p>}
      <div className="time-edit-actions">
        <button type="button" className="btn small primary" disabled={busy} onClick={() => void save()}>
          {open === "new" ? "Book it" : "Save booking"}
        </button>
        <button type="button" className="btn small" onClick={() => setOpen(null)}>Cancel</button>
      </div>
    </div>
  );

  return (
    <section className="time-box" aria-label="Booked time">
      <div className="time-head"><span>Booked time</span></div>
      {booked.map((b) =>
        open === b.id ? (
          <div key={b.id}>{form}</div>
        ) : (
          <div key={b.id} className="time-row">
            <span>
              {fmtShortDate(isoToLocalDate(b.starts_at))} · {fmtClock(b.starts_at)} to {fmtClock(b.ends_at as string)}
              {passed(b) ? " · passed" : ""}
            </span>
            <span className="time-len">{fmtDuration(blockMinutes(b))}</span>
            <button type="button" className="icon-btn" aria-label={`Change the booking on ${fmtLongDate(isoToLocalDate(b.starts_at))}`} onClick={() => start(b.id, { date: isoToLocalDate(b.starts_at), start: isoToTimeInput(b.starts_at), end: isoToTimeInput(b.ends_at as string) })}>
              <Pencil size={18} aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" aria-label={`Remove the booking on ${fmtLongDate(isoToLocalDate(b.starts_at))}`} onClick={() => void ledger.deleteBlock(b.id)}>
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </div>
        ),
      )}
      {open === "new" ? form : (
        <button type="button" className="btn small" onClick={() => start("new", fresh())}>
          <CalendarClock size={16} aria-hidden="true" /> {booked.length === 0 ? "Book time" : "Book another time"}
        </button>
      )}
    </section>
  );
}
