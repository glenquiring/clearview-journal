// Path: src/components/EntrySheet.tsx   Change type: REPLACEMENT (book time for a task)
// One sheet for creating and editing every kind of commitment.

import { CalendarClock, CalendarPlus, Copy, Download, Play, Square, Trash2, X, Pencil } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { combine, fmtClock, fmtDuration, fmtLongDate, fmtShortDate, isoToLocalDate, isoToTimeInput, localDateStr, sameDayAhead } from "../lib/dates";
import { fmtMoney, sumCents } from "../lib/expenses";
import { asksPurpose, labelsForArea } from "../lib/labels";
import { blockMinutes, blocksOf, nextPlanned, sumMinutes, isAllDay } from "../lib/ledger";
import { icsFileName, toIcs, toOutlookEvent, toOutlookWebUrl, toPlainText } from "../lib/outlook";
import { REPEAT_CHOICES, repeatLabel } from "../lib/repeats";
import { CommitmentInput, useLedger } from "../lib/store";
import { CommitmentKind, CONTACT_LABELS, CONTACT_ORDER, ContactType, FLAG_ASKS, FLAG_LABELS, FLAG_ORDER, KIND_LABELS, Outcome, OUTCOME_LABELS, OUTCOME_ORDER, PriorityFlag } from "../lib/types";
import { ExpenseTarget } from "./ExpenseSheet";
import BookTime, { BookingDraft, BookingFields, readBooking } from "./BookTime";
import TagPicker from "./TagPicker";
import TaskProgress from "./TaskProgress";

/** Values a new entry can start with, for example from Claude capture. Times are HH:MM. */
export interface Prefill {
  start?: string;
  end?: string;
  person?: string;
  location?: string;
  areaId?: string;
  dueDate?: string;
  flag?: PriorityFlag;
  notes?: string;
}

export type SheetTarget =
  | { mode: "new"; title?: string; day?: string; kind?: CommitmentKind; prefill?: Prefill }
  | { mode: "edit"; id: string };

const KINDS: CommitmentKind[] = ["task", "appointment", "milestone", "log"];
const pad = (n: number) => String(n).padStart(2, "0");

/** The next half hour, as HH:MM, and one hour after it. */
function defaultTimes(): { start: string; end: string } {
  const d = new Date();
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  const start = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const endHour = Math.min(d.getHours() + 1, 23);
  return { start, end: `${pad(endHour)}:${endHour === d.getHours() ? "59" : pad(d.getMinutes())}` };
}

interface Props {
  target: SheetTarget;
  onClose: () => void;
  /** Leaves this sheet and opens the expense sheet. */
  onExpense: (target: ExpenseTarget) => void;
}

export default function EntrySheet({ target, onClose, onExpense }: Props) {
  const ledger = useLedger();
  const existing = target.mode === "edit" ? ledger.commitments.find((c) => c.id === target.id) : undefined;
  const planned = existing ? nextPlanned(ledger.blocks, existing.id) : undefined;
  const actual = existing ? blocksOf(ledger.blocks, existing.id, "actual") : [];
  const spent = existing ? ledger.expenses.filter((e) => e.commitment_id === existing.id) : [];
  const times = defaultTimes();
  const startDay = target.mode === "new" && target.day ? target.day : localDateStr();
  const pre: Prefill = (target.mode === "new" && target.prefill) || {};
  const rule = existing?.repeat_id ? ledger.repeats.find((r) => r.id === existing.repeat_id) : undefined;

  const [kind, setKind] = useState<CommitmentKind>(existing?.kind ?? (target.mode === "new" ? (target.kind ?? "task") : "task"));
  const [title, setTitle] = useState(existing?.title ?? (target.mode === "new" ? (target.title ?? "") : ""));
  const [areaId, setAreaId] = useState<string>(existing ? (existing.area_id ?? "") : (pre.areaId ?? ledger.defaultAreaId ?? ""));
  // A journal entry with one finished stretch of time: its date and times are edited right in the form.
  const single = existing?.kind === "log" && actual.length === 1 && actual[0].ends_at ? actual[0] : undefined;
  const shown = planned ?? single;
  const [date, setDate] = useState(shown ? isoToLocalDate(shown.starts_at) : (existing?.due_date ?? startDay));
  const [start, setStart] = useState(shown ? isoToTimeInput(shown.starts_at) : (pre.start ?? times.start));
  const [end, setEnd] = useState(shown?.ends_at ? isoToTimeInput(shown.ends_at) : (pre.end ?? times.end));
  const [allDay, setAllDay] = useState(existing ? isAllDay(existing, ledger.blocks) : false);
  const [editing, setEditing] = useState<{ id: string; date: string; start: string; end: string } | null>(null);
  const [dueDate, setDueDate] = useState(existing?.due_date ?? pre.dueDate ?? "");
  const [flag, setFlag] = useState<PriorityFlag | "">(existing?.priority_flag ?? pre.flag ?? "");
  // A new task can be booked as it is made; a saved one is booked in its own box.
  const [booking, setBooking] = useState<BookingDraft | null>(null);
  const [delegatedTo, setDelegatedTo] = useState(existing?.delegated_to ?? "");
  const [person, setPerson] = useState(existing?.person ?? pre.person ?? "");
  const [location, setLocation] = useState(existing?.location ?? pre.location ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? pre.notes ?? "");
  const [contactType, setContactType] = useState<ContactType | "">(existing?.contact_type ?? "");
  const [outcome, setOutcome] = useState<Outcome | "">(existing?.outcome ?? "");
  const [repeatChoice, setRepeatChoice] = useState("");
  const [repeatUntil, setRepeatUntil] = useState("");
  const [confirmStop, setConfirmStop] = useState(false);
  const [tagIds, setTagIds] = useState<string[]>(() =>
    existing ? ledger.links.filter((l) => l.commitment_id === existing.id).map((l) => l.tag_id) : [],
  );
  // Labels already saved on an entry stay in view, even in an area that does not ask for them.
  const [hadLabels] = useState(tagIds.length > 0);
  const [handoff, setHandoff] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Manual "add time" row (edit mode).
  const [addDate, setAddDate] = useState(startDay);
  const [addStart, setAddStart] = useState(times.start);
  const [addEnd, setAddEnd] = useState(times.end);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // The entry was deleted (here or on another device) while the sheet was open.
  if (target.mode === "edit" && !existing) return null;

  const asks = hadLabels || asksPurpose(ledger.areas, areaId || null);
  const hasSubcategories = ledger.tags.some((t) => t.kind === "subcategory" && (!t.area_id || t.area_id === (areaId || null)));
  const timed = kind === "appointment" || (kind === "log" && (!existing || Boolean(single)));
  const wholeDay = kind === "appointment" && allDay;
  const passedFix = sameDayAhead(date, localDateStr());
  const isRunningHere = actual.some((b) => b.ends_at === null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setFormError("Give it a title.");
    const input: CommitmentInput = {
      kind,
      title,
      area_id: areaId || null,
      person,
      location,
      notes,
      due_date: kind === "milestone" || wholeDay ? date : kind === "task" ? dueDate || null : null,
      priority_flag: kind === "task" ? flag || null : null,
      delegated_to: delegatedTo,
      tag_ids: asks ? labelsForArea(ledger.tags, tagIds, areaId || null) : [],
      ...(kind === "log" ? { contact_type: contactType || null, outcome: contactType && outcome ? outcome : null } : {}),
    };
    if (kind === "milestone" && !date) return setFormError("Pick the milestone's date.");
    if (kind === "task" && flag === "hard_deadline" && !dueDate) return setFormError("A hard deadline needs a due date.");
    if (kind === "task" && flag === "delegated" && !delegatedTo.trim()) return setFormError("Say who it's delegated to.");
    let moved: { start: Date; end: Date } | null = null;
    if (wholeDay && !date) return setFormError("Pick the appointment's date.");
    if (timed && !wholeDay) {
      if (!date || !start || !end) return setFormError("Pick a date, start and end time.");
      const span = { start: combine(date, start), end: combine(date, end) };
      if (span.end <= span.start) return setFormError("The end time must be after the start time.");
      if (kind === "appointment") input.planned = span;
      else input.actual = span;
      // An existing journal entry: its one stretch of time moves with the date and times.
      if (single && (span.start.toISOString() !== single.starts_at || span.end.toISOString() !== single.ends_at)) moved = span;
    }
    const choice = REPEAT_CHOICES.find((c) => c.id === repeatChoice);
    if (!existing && kind === "task" && booking && !choice) {
      const read = readBooking(booking);
      if ("problem" in read) return setFormError(read.problem);
      input.planned = read.span;
    }
    const startsOn = kind === "task" ? dueDate : date;
    if (!existing && choice) {
      if (!startsOn) return setFormError("A repeating task needs a first due date.");
      if (repeatUntil && repeatUntil < startsOn) return setFormError("The last date must be on or after the first.");
    }
    setFormError(null);
    setBusy(true);
    const ok = existing
      ? await ledger.updateCommitment(existing.id, input)
      : choice
        ? await ledger.addRepeating(input, { frequency: choice.frequency, every: choice.every, starts_on: startsOn, ends_on: repeatUntil || null })
        : await ledger.addCommitment(input);
    const timeOk = ok && existing && single && moved ? await ledger.updateBlock(single.id, moved) : true;
    setBusy(false);
    if (ok && timeOk) onClose();
  };

  const saveTime = async () => {
    if (!editing) return;
    if (!editing.date || !editing.start || !editing.end) return setFormError("Pick a date, start and end time.");
    const span = { start: combine(editing.date, editing.start), end: combine(editing.date, editing.end) };
    if (!(span.end > span.start)) return setFormError("The end time must be after the start time.");
    setFormError(null);
    if (await ledger.updateBlock(editing.id, span)) {
      // Keep the form's own date and times in step when this is the entry's one stretch.
      if (single && single.id === editing.id) {
        setDate(editing.date);
        setStart(editing.start);
        setEnd(editing.end);
      }
      setEditing(null);
    }
  };

  const addTime = async () => {
    if (!existing) return;
    const span = { start: combine(addDate, addStart), end: combine(addDate, addEnd) };
    if (!(span.end > span.start)) return setFormError("The end time must be after the start time.");
    setFormError(null);
    await ledger.addActual(existing.id, span);
  };

  // Outlook hand-off works from the saved entry, not from unsaved edits in this sheet.
  const outlookEvent = existing ? toOutlookEvent(existing, planned) : null;
  const sent = async (note: string) => {
    if (!existing) return;
    setHandoff(note);
    await ledger.markSentToOutlook(existing.id);
  };
  const openOutlookWeb = () => {
    if (!outlookEvent) return;
    window.open(toOutlookWebUrl(outlookEvent), "_blank", "noopener");
    void sent("Opened in Outlook on the web. Press Save there.");
  };
  const downloadIcs = () => {
    if (!outlookEvent) return;
    const url = URL.createObjectURL(new Blob([toIcs(outlookEvent)], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = icsFileName(outlookEvent);
    link.click();
    URL.revokeObjectURL(url);
    void sent("Calendar file downloaded. Open it to add it to Outlook.");
  };
  const copyText = async () => {
    if (!outlookEvent) return;
    try {
      await navigator.clipboard.writeText(toPlainText(outlookEvent));
      void sent("Copied. Paste it into Outlook.");
    } catch {
      setFormError("This browser didn't allow copying. Try the calendar file instead.");
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="sheet-head">
          <h2 id="sheet-title">{existing ? KIND_LABELS[existing.kind] : "New entry"}</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={save} className="sheet-body">
          {!existing && (
            <div className="segmented" role="group" aria-label="Kind of entry">
              {KINDS.map((k) => (
                <button key={k} type="button" className={k === kind ? "seg on" : "seg"} aria-pressed={k === kind} onClick={() => setKind(k)}>
                  {KIND_LABELS[k]}
                </button>
              ))}
            </div>
          )}

          {existing?.kind === "task" && <TaskProgress task={existing} />}
          {existing?.kind === "task" && !existing.done && <BookTime task={existing} defaults={times} />}

          <label className="field">
            <span>Title</span>
            <input type="text" value={title} maxLength={200} autoFocus={!existing} onChange={(e) => setTitle(e.target.value)} />
          </label>

          <label className="field">
            <span>Area</span>
            <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              <option value="">No area</option>
              {ledger.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>

          {(timed || kind === "milestone") && (
            <div className="field-row">
              <label className="field full">
                <span>Date</span>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              {/* An appointment or milestone in the past is nearly always the wrong year. Say so before it is saved. */}
              {kind !== "log" && passedFix && (
                <p className="field-warning" role="alert">
                  <span>{fmtLongDate(date)} has already passed.</span>
                  <button type="button" className="btn small" onClick={() => setDate(passedFix)}>
                    Change to {fmtLongDate(passedFix)}
                  </button>
                </p>
              )}
              {kind === "appointment" && (
                <label className="check-row full">
                  <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
                  <span>All day</span>
                </label>
              )}
              {timed && !wholeDay && (
                <>
                  <label className="field half">
                    <span>Start</span>
                    <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
                  </label>
                  <label className="field half">
                    <span>End</span>
                    <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
                  </label>
                </>
              )}
            </div>
          )}

          {kind === "task" && (
            <div className="field-row">
              <label className="field grow">
                <span>Priority</span>
                <select value={flag} onChange={(e) => setFlag(e.target.value as PriorityFlag | "")}>
                  <option value="">None</option>
                  {FLAG_ORDER.map((f) => (
                    <option key={f} value={f}>
                      {FLAG_LABELS[f]}
                    </option>
                  ))}
                </select>
                <small className="ask">{flag ? FLAG_ASKS[flag] : "What makes this matter?"}</small>
              </label>
              <label className="field grow">
                <span>Due date</span>
                <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </label>
            </div>
          )}
          {kind === "task" && flag === "delegated" && (
            <label className="field">
              <span>Delegated to</span>
              <input type="text" value={delegatedTo} onChange={(e) => setDelegatedTo(e.target.value)} />
            </label>
          )}

          {!existing && kind === "task" && !repeatChoice && (
            <div className="book-new">
              {booking ? (
                <>
                  <BookingFields value={booking} onChange={setBooking} />
                  <button type="button" className="btn small" onClick={() => setBooking(null)}>Don't book time</button>
                </>
              ) : (
                <button type="button" className="btn small" onClick={() => setBooking({ date: dueDate > startDay ? dueDate : startDay, ...times })}>
                  <CalendarClock size={16} aria-hidden="true" /> Book time
                </button>
              )}
            </div>
          )}

          {(kind === "appointment" || (kind === "log" && contactType !== "")) && (
            <div className="field-row">
              <label className="field grow">
                <span>Person</span>
                <input type="text" value={person} onChange={(e) => setPerson(e.target.value)} />
              </label>
              <label className="field grow">
                <span>Location</span>
                <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} />
              </label>
            </div>
          )}

          {!existing && kind !== "log" && (
            <div className="field-row">
              <label className="field half">
                <span>Repeats</span>
                <select value={repeatChoice} onChange={(e) => setRepeatChoice(e.target.value)}>
                  <option value="">Does not repeat</option>
                  {REPEAT_CHOICES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              {repeatChoice && (
                <label className="field half">
                  <span>Until (optional)</span>
                  <input type="date" value={repeatUntil} onChange={(e) => setRepeatUntil(e.target.value)} />
                </label>
              )}
            </div>
          )}
          {existing && rule && (
            <section className="time-box" aria-label="Repeating entry">
              <div className="time-head">
                <span>
                  {repeatLabel(rule)}
                  {rule.ends_on ? `, until ${fmtShortDate(rule.ends_on)}` : ""}
                </span>
              </div>
              <p className="muted small note">Changes here apply to this one only.</p>
              {(!rule.ends_on || rule.ends_on > localDateStr()) &&
                (confirmStop ? (
                  <button
                    type="button"
                    className="btn danger small"
                    onClick={async () => {
                      if (await ledger.stopRepeat(rule.id)) onClose();
                    }}
                  >
                    Confirm: remove future ones
                  </button>
                ) : (
                  <button type="button" className="btn small" onClick={() => setConfirmStop(true)}>
                    Stop repeating
                  </button>
                ))}
            </section>
          )}

          {kind === "log" && (
            <div className="field-row">
              <label className="field grow">
                <span>Contact</span>
                <select value={contactType} onChange={(e) => setContactType(e.target.value as ContactType | "")}>
                  <option value="">Not a call or visit</option>
                  {CONTACT_ORDER.map((t) => (
                    <option key={t} value={t}>
                      {CONTACT_LABELS[t]}
                    </option>
                  ))}
                </select>
              </label>
              {contactType && (
                <label className="field grow">
                  <span>Outcome</span>
                  <select value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome | "")}>
                    <option value="">Not recorded</option>
                    {OUTCOME_ORDER.map((o) => (
                      <option key={o} value={o}>
                        {OUTCOME_LABELS[o]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {asks && <div className="field-row">
            <TagPicker kind="category" value={tagIds} onChange={setTagIds} />
            {hasSubcategories && <TagPicker kind="subcategory" areaId={areaId || null} value={tagIds} onChange={setTagIds} />}
            <TagPicker value={tagIds} onChange={setTagIds} />
          </div>}

          <label className="field">
            <span>Notes</span>
            <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>

          {outlookEvent && (
            <section className="time-box" aria-label="Send to Outlook">
              <div className="time-head">
                <span>Send to Outlook</span>
                {existing?.sent_to_outlook_at && <span>Sent {fmtShortDate(isoToLocalDate(existing.sent_to_outlook_at))}</span>}
              </div>
              <div className="sheet-actions">
                <button type="button" className="btn small" onClick={openOutlookWeb}>
                  <CalendarPlus size={16} aria-hidden="true" /> Outlook web
                </button>
                <button type="button" className="btn small" onClick={downloadIcs}>
                  <Download size={16} aria-hidden="true" /> Calendar file
                </button>
                <button type="button" className="btn small" onClick={() => void copyText()}>
                  <Copy size={16} aria-hidden="true" /> Copy as text
                </button>
              </div>
              <p className="muted small note" role="status">
                {handoff ?? "Uses the saved entry. Save changes first if you edited above."}
              </p>
            </section>
          )}

          {existing && existing.kind !== "milestone" && (
            <section className="time-box" aria-label="Time recorded">
              <div className="time-head">
                <span>Time recorded</span>
                <strong>{fmtDuration(sumMinutes(actual))}</strong>
              </div>
              {actual.length === 0 && <p className="empty small">None yet.</p>}
              {actual.map((b) =>
                editing?.id === b.id ? (
                  <div key={b.id} className="time-edit">
                    <div className="field-row tight">
                      <label className="field full">
                        <span>Date</span>
                        <input type="date" value={editing.date} onChange={(e) => setEditing({ ...editing, date: e.target.value })} />
                      </label>
                      <label className="field half">
                        <span>Start</span>
                        <input type="time" value={editing.start} onChange={(e) => setEditing({ ...editing, start: e.target.value })} />
                      </label>
                      <label className="field half">
                        <span>End</span>
                        <input type="time" value={editing.end} onChange={(e) => setEditing({ ...editing, end: e.target.value })} />
                      </label>
                    </div>
                    <div className="time-edit-actions">
                      <button type="button" className="btn small primary" onClick={() => void saveTime()}>
                        Save this time
                      </button>
                      <button type="button" className="btn small" onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div key={b.id} className="time-row">
                    <span>
                      {fmtShortDate(isoToLocalDate(b.starts_at))} · {fmtClock(b.starts_at)} to {b.ends_at ? fmtClock(b.ends_at) : "now"}
                    </span>
                    <span className="time-len">{b.ends_at ? fmtDuration(blockMinutes(b)) : "running"}</span>
                    {b.ends_at && (
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="Change this time"
                        onClick={() => setEditing({ id: b.id, date: isoToLocalDate(b.starts_at), start: isoToTimeInput(b.starts_at), end: isoToTimeInput(b.ends_at as string) })}
                      >
                        <Pencil size={18} aria-hidden="true" />
                      </button>
                    )}
                    <button type="button" className="icon-btn" aria-label="Remove this time" onClick={() => void ledger.deleteBlock(b.id)}>
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                ),
              )}
              <p className="time-add-title">Add more time</p>
              <div className="field-row tight">
                <label className="field full">
                  <span>Date</span>
                  <input type="date" value={addDate} onChange={(e) => setAddDate(e.target.value)} />
                </label>
                <label className="field half">
                  <span>Start</span>
                  <input type="time" value={addStart} onChange={(e) => setAddStart(e.target.value)} />
                </label>
                <label className="field half">
                  <span>End</span>
                  <input type="time" value={addEnd} onChange={(e) => setAddEnd(e.target.value)} />
                </label>
              </div>
              <button type="button" className="btn small" onClick={() => void addTime()}>
                Add this time
              </button>
            </section>
          )}

          {existing && existing.kind !== "milestone" && (
            <section className="time-box" aria-label="Expenses">
              <div className="time-head">
                <span>Expenses</span>
                <strong>{fmtMoney(sumCents(spent))}</strong>
              </div>
              {spent.map((e) => (
                <button key={e.id} type="button" className="time-row link-row" onClick={() => onExpense({ mode: "edit", id: e.id })}>
                  <span>
                    {fmtShortDate(e.spent_on)} · {e.payee}
                  </span>
                  <span className="time-len">{fmtMoney(e.total_cents)}</span>
                </button>
              ))}
              <div className="sheet-actions gap-top">
                <button
                  type="button"
                  className="btn small"
                  onClick={() => onExpense({ mode: "new", commitmentId: existing.id, areaId: existing.area_id, day: planned ? isoToLocalDate(planned.starts_at) : existing.kind === "appointment" ? (existing.due_date ?? undefined) : undefined })}
                >
                  Add expense
                </button>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => onExpense({ mode: "new", mileage: true, commitmentId: existing.id, areaId: existing.area_id, day: planned ? isoToLocalDate(planned.starts_at) : existing.kind === "appointment" ? (existing.due_date ?? undefined) : undefined })}
                >
                  Add mileage
                </button>
              </div>
            </section>
          )}

          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}

          <div className="sheet-actions">
            <button className="btn primary grow" type="submit" disabled={busy}>
              {busy ? "Saving…" : existing ? "Save changes" : "Add"}
            </button>
            {existing && existing.kind !== "milestone" && existing.kind !== "log" && (
              <button
                type="button"
                className="btn"
                onClick={() => void (isRunningHere ? ledger.stopTimer() : ledger.startTimer(existing.id))}
              >
                {isRunningHere ? <Square size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                {isRunningHere ? "Stop" : "Start timer"}
              </button>
            )}
          </div>

          {existing && (
            <div className="sheet-actions">
              {existing.kind !== "log" && (
                <button
                  type="button"
                  className="btn grow"
                  onClick={async () => {
                    if (await ledger.setDone(existing.id, !existing.done)) onClose();
                  }}
                >
                  {existing.done ? "Reopen" : "Mark done"}
                </button>
              )}
              {confirmDelete ? (
                <button
                  type="button"
                  className="btn danger"
                  onClick={async () => {
                    if (await ledger.deleteCommitment(existing.id)) onClose();
                  }}
                >
                  Confirm delete
                </button>
              ) : (
                <button type="button" className="btn" onClick={() => setConfirmDelete(true)}>
                  <Trash2 size={16} aria-hidden="true" /> Delete
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
