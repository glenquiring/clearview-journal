// Path: src/views/JournalView.tsx   Change type: NEW
// The journal: log where time went, keep a call and visit log, see the day and
// the week by category, and block time ahead for several events at once.

import { ChevronLeft, ChevronRight, Phone, Plus, Trash2 } from "lucide-react";
import { FormEvent, useMemo, useState } from "react";
import { SheetTarget } from "../components/EntrySheet";
import TagPicker from "../components/TagPicker";
import { addDays, combine, fmtClock, fmtDuration, fmtLongDate, fmtShortDate, fmtWeekday, isoToLocalDate, localDateStr, parseLocalDate, weekStart } from "../lib/dates";
import { asksPurpose, labelsForArea } from "../lib/labels";
import { byCategory, journalDay, JournalRow, nowTime, spanEnding, weekSheet } from "../lib/journal";
import { useLedger } from "../lib/store";
import { areaVar } from "../lib/themes";
import { Commitment, CONTACT_LABELS, CONTACT_ORDER, ContactType, labelText, Outcome, OUTCOME_LABELS, OUTCOME_ORDER } from "../lib/types";

type Tab = "day" | "week" | "contacts" | "plan";
const TABS: { tab: Tab; label: string }[] = [
  { tab: "day", label: "Day" },
  { tab: "week", label: "Week" },
  { tab: "contacts", label: "Calls & visits" },
  { tab: "plan", label: "Plan ahead" },
];
const QUICK_MINUTES = [15, 30, 45, 60, 90];

export default function JournalView({ day, setDay, onOpen, startOn = "day" }: { day: string; setDay: (day: string) => void; onOpen: (target: SheetTarget) => void; startOn?: Tab }) {
  const ledger = useLedger();
  const today = localDateStr();
  const [tab, setTab] = useState<Tab>(startOn);

  const categoryNames = useMemo(() => {
    const category = new Map(ledger.tags.filter((t) => t.kind === "category").map((t) => [t.id, t.name]));
    const byCommitment = new Map<string, string[]>();
    for (const link of ledger.links) {
      const name = category.get(link.tag_id);
      if (name) byCommitment.set(link.commitment_id, [...(byCommitment.get(link.commitment_id) ?? []), name]);
    }
    return (c: Commitment) => byCommitment.get(c.id) ?? [];
  }, [ledger.tags, ledger.links]);

  const step = tab === "week" ? 7 : 1;

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">{tab === "week" ? `Week of ${fmtShortDate(weekStart(day))}` : day === today ? "Today" : fmtWeekday(day)}</div>
          <h1>Time and contacts</h1>
          <p className="ask">Where did my time go, and who did I talk with?</p>
        </div>
        {(tab === "day" || tab === "week") && (
          <div className="head-actions">
            <button className="icon-btn" aria-label={tab === "week" ? "Previous week" : "Previous day"} onClick={() => setDay(addDays(day, -step))}>
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <button className="btn small" onClick={() => setDay(today)} disabled={day === today}>
              Today
            </button>
            <button className="icon-btn" aria-label={tab === "week" ? "Next week" : "Next day"} onClick={() => setDay(addDays(day, step))}>
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          </div>
        )}
      </header>

      <div className="segmented block" role="group" aria-label="Time and contacts view">
        {TABS.map((t) => (
          <button key={t.tab} className={tab === t.tab ? "seg on" : "seg"} aria-pressed={tab === t.tab} onClick={() => setTab(t.tab)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "day" && <DayTab day={day} categoryNames={categoryNames} onOpen={onOpen} />}
      {tab === "week" && <WeekTab day={day} categoryNames={categoryNames} setDay={(d) => { setDay(d); setTab("day"); }} />}
      {tab === "contacts" && <ContactsTab onOpen={onOpen} />}
      {tab === "plan" && <PlanTab day={day} />}
    </div>
  );
}

// ---------------------------------------------------------------
// Day: log time, log a contact, see where the day went
// ---------------------------------------------------------------

function DayTab({ day, categoryNames, onOpen }: { day: string; categoryNames: (c: Commitment) => string[]; onOpen: (target: SheetTarget) => void }) {
  const ledger = useLedger();
  const [form, setForm] = useState<"time" | "contact">("time");
  const [fill, setFill] = useState<{ start: string; end: string; n: number } | null>(null);
  const journal = journalDay(ledger.commitments, ledger.blocks, day);
  const logged = journal.rows.filter((r): r is JournalRow => r.type === "block");
  const shares = byCategory(logged, categoryNames);
  const areaColor = (id: string | null) => ledger.areas.find((a) => a.id === id)?.color;
  const hm = (d: Date) => fmtClock(d.toISOString());

  return (
    <>
      <div className="segmented two block" role="group" aria-label="What to log">
        <button className={form === "time" ? "seg on" : "seg"} aria-pressed={form === "time"} onClick={() => setForm("time")}>
          Log time
        </button>
        <button className={form === "contact" ? "seg on" : "seg"} aria-pressed={form === "contact"} onClick={() => setForm("contact")}>
          <Phone size={15} aria-hidden="true" /> Log a call or visit
        </button>
      </div>
      <LogForm key={`${form}-${day}-${fill?.n ?? 0}`} day={day} contact={form === "contact"} span={fill} />

      <section aria-labelledby="journal-day-h">
        <h2 id="journal-day-h">
          {fmtLongDate(day)}
          <span className="count">{fmtDuration(Math.round(journal.loggedMinutes))} logged</span>
        </h2>
        {journal.rows.length === 0 ? (
          <p className="empty">Nothing logged for this day yet.</p>
        ) : (
          <ul className="list card">
            {journal.rows.map((row) =>
              row.type === "gap" ? (
                <li key={`gap-${row.start.getTime()}`} className="row gap-row">
                  <span className="row-main">
                    <span className="row-time">
                      {hm(row.start)}
                      <span>{hm(row.end)}</span>
                    </span>
                    <span className="row-text">
                      <span className="row-title regular">Unlogged</span>
                      <span className="row-meta">{fmtDuration(Math.round(row.minutes))}</span>
                    </span>
                  </span>
                  <button
                    className="btn small"
                    onClick={() => {
                      const t = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
                      setFill({ start: t(row.start), end: t(row.end), n: (fill?.n ?? 0) + 1 });
                      window.scrollTo({ top: 0 });
                    }}
                  >
                    Fill in
                  </button>
                </li>
              ) : (
                <li key={row.block.id} className="row">
                  <button className="row-main" onClick={() => onOpen({ mode: "edit", id: row.commitment.id })}>
                    <span className="row-time">
                      {hm(row.start)}
                      <span>{row.running ? "running" : hm(row.end)}</span>
                    </span>
                    <span className="bar" style={{ background: areaVar(areaColor(row.commitment.area_id) ?? "primary") }} aria-hidden="true" />
                    <span className="row-text">
                      <span className="row-title">{row.commitment.title}</span>
                      <span className="row-meta">
                        {[
                          fmtDuration(Math.round(row.minutes)),
                          row.commitment.contact_type ? CONTACT_LABELS[row.commitment.contact_type] : "",
                          row.commitment.outcome ? OUTCOME_LABELS[row.commitment.outcome] : "",
                          categoryNames(row.commitment).join(", "),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
      </section>

      {shares.length > 0 && (
        <section aria-labelledby="journal-share-h">
          <h2 id="journal-share-h">Where the day went</h2>
          <table className="report-table">
            <thead>
              <tr>
                <th scope="col">Purpose</th>
                <th scope="col" className="num">Time</th>
                <th scope="col" className="num">Share</th>
              </tr>
            </thead>
            <tbody>
              {shares.map((s) => (
                <tr key={s.label}>
                  <td>
                    {labelText(s.label)}
                    <span className="bars" aria-hidden="true">
                      <span className="bar-actual" style={{ width: `${Math.round((s.minutes / journal.loggedMinutes) * 100)}%` }} />
                    </span>
                  </td>
                  <td className="num">{fmtDuration(Math.round(s.minutes))}</td>
                  <td className="num">{Math.round((s.minutes / journal.loggedMinutes) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small note">An entry with several purposes is split evenly between them.</p>
        </section>
      )}
    </>
  );
}

/** One form for both: a stretch of time, or a contact with someone. Saves a time log. */
function LogForm({ day, contact, span }: { day: string; contact: boolean; span: { start: string; end: string } | null }) {
  const ledger = useLedger();
  const initial = span ?? spanEnding(day, nowTime(), 30);
  const [what, setWhat] = useState("");
  const [person, setPerson] = useState("");
  const [contactType, setContactType] = useState<ContactType>("call");
  const [outcome, setOutcome] = useState<Outcome | "">("");
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [areaId, setAreaId] = useState(ledger.defaultAreaId ?? "");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [followDue, setFollowDue] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const asks = asksPurpose(ledger.areas, areaId || null);
  const labels = asks ? labelsForArea(ledger.tags, tagIds, areaId || null) : [];
  const minutes = start && end && end > start ? (combine(day, end).getTime() - combine(day, start).getTime()) / 60_000 : 0;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(null);
    if (contact && !person.trim()) return setProblem("Who was it with?");
    if (!contact && !what.trim()) return setProblem("Say what the time was spent on.");
    if (!start || !end || end <= start) return setProblem("The end time must be after the start time.");
    setProblem(null);
    setBusy(true);
    const title = contact ? `${CONTACT_LABELS[contactType]}: ${person.trim()}${what.trim() ? ` (${what.trim()})` : ""}` : what.trim();
    const ok = await ledger.addCommitment({
      kind: "log",
      title,
      area_id: areaId || null,
      person: contact ? person : null,
      notes,
      tag_ids: labels,
      contact_type: contact ? contactType : null,
      outcome: contact && outcome ? outcome : null,
      actual: { start: combine(day, start), end: combine(day, end) },
    });
    let task = false;
    if (ok && contact && followUp.trim()) {
      task = await ledger.addCommitment({ kind: "task", title: followUp.trim(), area_id: areaId || null, person, due_date: followDue || null, tag_ids: labels.filter((id) => ledger.tags.find((t) => t.id === id)?.kind !== "tag") });
    }
    if (ok) {
      setSaved(`Logged ${fmtDuration(Math.round(minutes))}: ${title}.${task ? " Follow-up task added." : ""}`);
      setWhat("");
      setPerson("");
      setNotes("");
      setOutcome("");
      setFollowUp("");
      setFollowDue("");
      // The next entry starts where this one ended.
      const next = spanEnding(day, nowTime(), 30);
      setStart(end);
      setEnd(next.end > end ? next.end : end);
    }
    setBusy(false);
  };

  return (
    <form className="card log-form" onSubmit={(e) => void save(e)} aria-label={contact ? "Log a call or visit" : "Log time"}>
      {contact && (
        <>
          <div className="segmented block" role="group" aria-label="Kind of contact">
            {CONTACT_ORDER.map((type) => (
              <button key={type} type="button" className={contactType === type ? "seg on" : "seg"} aria-pressed={contactType === type} onClick={() => setContactType(type)}>
                {CONTACT_LABELS[type]}
              </button>
            ))}
          </div>
          <div className="field-row">
            <label className="field grow">
              <span>With</span>
              <input type="text" value={person} maxLength={120} onChange={(e) => setPerson(e.target.value)} />
            </label>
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
          </div>
        </>
      )}
      <label className="field">
        <span>{contact ? "About (optional)" : "What the time went to"}</span>
        <input type="text" value={what} maxLength={160} placeholder={contact ? "Renewal conversation" : "Renewal calls"} onChange={(e) => setWhat(e.target.value)} />
      </label>
      <div className="field-row">
        <label className="field half">
          <span>Start</span>
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="field half">
          <span>End</span>
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <label className="field half">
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
      </div>
      <div className="chips" role="group" aria-label="How long, ending at the end time">
        {QUICK_MINUTES.map((n) => (
          <button key={n} type="button" className={Math.round(minutes) === n ? "chip on" : "chip plain"} aria-pressed={Math.round(minutes) === n} onClick={() => setStart(spanEnding(day, end, n).start)}>
            {fmtDuration(n)}
          </button>
        ))}
        <span className="muted small log-length">{minutes > 0 ? `${fmtDuration(Math.round(minutes))} in all` : ""}</span>
      </div>
      {asks && <div className="field-row">
        <TagPicker kind="category" value={tagIds} onChange={setTagIds} />
        {ledger.tags.some((t) => t.kind === "subcategory" && (!t.area_id || t.area_id === (areaId || null))) && (
          <TagPicker kind="subcategory" areaId={areaId || null} value={tagIds} onChange={setTagIds} />
        )}
        <TagPicker value={tagIds} onChange={setTagIds} />
      </div>}
      {contact && (
        <>
          <label className="field">
            <span>Notes about the conversation</span>
            <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div className="field-row">
            <label className="field grow">
              <span>Follow-up task (optional)</span>
              <input type="text" value={followUp} maxLength={160} placeholder="Send the giving levels sheet" onChange={(e) => setFollowUp(e.target.value)} />
            </label>
            <label className="field half">
              <span>Due</span>
              <input type="date" value={followDue} onChange={(e) => setFollowDue(e.target.value)} />
            </label>
          </div>
        </>
      )}
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      {saved && (
        <p className="banner" role="status">
          {saved}
        </p>
      )}
      <button className="btn primary" type="submit" disabled={busy}>
        {contact ? "Log the contact" : "Log the time"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------
// Week: the timesheet
// ---------------------------------------------------------------

function WeekTab({ day, categoryNames, setDay }: { day: string; categoryNames: (c: Commitment) => string[]; setDay: (day: string) => void }) {
  const ledger = useLedger();
  const sheet = weekSheet(ledger.commitments, ledger.blocks, weekStart(day), categoryNames);
  const cell = (m: number) => (m > 0 ? fmtDuration(Math.round(m)) : "");

  if (sheet.total === 0) return <p className="empty">Nothing logged this week yet.</p>;
  return (
    <section aria-label="Week timesheet">
      <div className="sheet-scroll">
        <table className="report-table timesheet">
          <thead>
            <tr>
              <th scope="col">Purpose</th>
              {sheet.days.map((d) => (
                <th key={d} scope="col" className="num">
                  <button className="th-btn" onClick={() => setDay(d)} aria-label={`Open ${fmtLongDate(d)}`}>
                    {parseLocalDate(d).toLocaleDateString("en-US", { weekday: "short" })}
                    <span>{Number(d.slice(8))}</span>
                  </button>
                </th>
              ))}
              <th scope="col" className="num">Total</th>
              <th scope="col" className="num">Share</th>
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((r) => (
              <tr key={r.label}>
                <th scope="row">{labelText(r.label)}</th>
                {r.minutes.map((m, i) => (
                  <td key={sheet.days[i]} className="num">
                    {cell(m)}
                  </td>
                ))}
                <td className="num strong">{cell(r.total)}</td>
                <td className="num">{Math.round((r.total / sheet.total) * 100)}%</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">All logged time</th>
              {sheet.dayTotals.map((m, i) => (
                <td key={sheet.days[i]} className="num strong">
                  {cell(m)}
                </td>
              ))}
              <td className="num strong">{cell(sheet.total)}</td>
              <td className="num">100%</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="muted small note">Logged time only. An entry with several purposes is split evenly between them. Select a day to open it.</p>
    </section>
  );
}

// ---------------------------------------------------------------
// Calls & visits: the contact log
// ---------------------------------------------------------------

function ContactsTab({ onOpen }: { onOpen: (target: SheetTarget) => void }) {
  const ledger = useLedger();
  const [text, setText] = useState("");
  const [type, setType] = useState<ContactType | "">("");
  const query = text.trim().toLowerCase();
  const when = (c: Commitment) => ledger.blocks.find((b) => b.commitment_id === c.id && b.kind === "actual")?.starts_at ?? c.created_at;
  const contacts = ledger.commitments
    .filter((c) => c.contact_type && (!type || c.contact_type === type))
    .filter((c) => !query || `${c.person ?? ""} ${c.title} ${c.notes ?? ""}`.toLowerCase().includes(query))
    .map((c) => ({ c, at: when(c) }))
    .sort((a, b) => b.at.localeCompare(a.at));

  return (
    <section aria-label="Calls and visits">
      <div className="field-row">
        <label className="field grow">
          <span>Find by name or words</span>
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <label className="field half">
          <span>Kind</span>
          <select value={type} onChange={(e) => setType(e.target.value as ContactType | "")}>
            <option value="">All</option>
            {CONTACT_ORDER.map((t) => (
              <option key={t} value={t}>
                {CONTACT_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {contacts.length === 0 ? (
        <p className="empty">{query || type ? "No calls or visits match." : "No calls or visits logged yet. Use “Log a call or visit” on the Day tab."}</p>
      ) : (
        <ul className="list card">
          {contacts.map(({ c, at }) => (
            <li key={c.id} className="row">
              <button className="row-main" onClick={() => onOpen({ mode: "edit", id: c.id })}>
                <span className="row-time">
                  {fmtShortDate(isoToLocalDate(at))}
                  <span>{fmtClock(at)}</span>
                </span>
                <span className="row-text">
                  <span className="row-title">{c.person || c.title}</span>
                  <span className="row-meta">{[c.contact_type ? CONTACT_LABELS[c.contact_type] : "", c.outcome ? OUTCOME_LABELS[c.outcome] : ""].filter(Boolean).join(" · ")}</span>
                  {c.notes && <span className="row-meta clamp">{c.notes}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small note">Shows the last 400 days. Select one to read or change it.</p>
    </section>
  );
}

// ---------------------------------------------------------------
// Plan ahead: block time for several events in one step
// ---------------------------------------------------------------

interface PlanRow {
  key: number;
  title: string;
  start: string;
  end: string;
}

function PlanTab({ day }: { day: string }) {
  const ledger = useLedger();
  const [date, setDate] = useState(day);
  const [areaId, setAreaId] = useState(ledger.defaultAreaId ?? "");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [rows, setRows] = useState<PlanRow[]>([
    { key: 1, title: "", start: "09:00", end: "10:00" },
    { key: 2, title: "", start: "10:00", end: "11:00" },
  ]);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const asks = asksPurpose(ledger.areas, areaId || null);
  const labels = asks ? labelsForArea(ledger.tags, tagIds, areaId || null) : [];
  const filled = rows.filter((r) => r.title.trim());
  const change = (key: number, patch: Partial<PlanRow>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () =>
    setRows((list) => {
      const last = list[list.length - 1];
      const next = last ? spanEnding(date, last.end, 0).end : "09:00";
      const [h, m] = next.split(":").map(Number);
      const end = h >= 23 ? "23:59" : `${String(h + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      return [...list, { key: (last?.key ?? 0) + 1, title: "", start: next, end }];
    });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(null);
    if (!date) return setProblem("Choose the day.");
    if (filled.length === 0) return setProblem("Name at least one block.");
    const bad = filled.find((r) => !r.start || !r.end || r.end <= r.start);
    if (bad) return setProblem(`“${bad.title.trim()}” needs an end time after its start time.`);
    setProblem(null);
    setBusy(true);
    let added = 0;
    for (const r of filled) {
      if (await ledger.addCommitment({ kind: "appointment", title: r.title.trim(), area_id: areaId || null, tag_ids: labels, planned: { start: combine(date, r.start), end: combine(date, r.end) } })) added += 1;
    }
    if (added === filled.length) {
      setSaved(`Blocked ${added} ${added === 1 ? "stretch" : "stretches"} on ${fmtLongDate(date)}. You will see them in Today and Week.`);
      setRows([{ key: Date.now(), title: "", start: "09:00", end: "10:00" }]);
    }
    setBusy(false);
  };

  return (
    <form className="card log-form" onSubmit={(e) => void save(e)} aria-label="Plan ahead">
      <p className="muted">Reserve time for several things at once. Each line becomes an appointment on that day, ready to send to Outlook.</p>
      <div className="field-row">
        <label className="field grow">
          <span>Day</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field grow">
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
      </div>
      {asks && <div className="field-row">
        <TagPicker kind="category" value={tagIds} onChange={setTagIds} />
        {ledger.tags.some((t) => t.kind === "subcategory" && (!t.area_id || t.area_id === (areaId || null))) && (
          <TagPicker kind="subcategory" areaId={areaId || null} value={tagIds} onChange={setTagIds} />
        )}
        <TagPicker value={tagIds} onChange={setTagIds} />
      </div>}
      <ul className="plan-rows" aria-label="Blocks of time">
        {rows.map((r, i) => (
          <li key={r.key} className="plan-row">
            <input type="text" aria-label={`Block ${i + 1}: what it is for`} placeholder="What it is for" value={r.title} maxLength={160} onChange={(e) => change(r.key, { title: e.target.value })} />
            <input type="time" aria-label={`Block ${i + 1}: start`} value={r.start} onChange={(e) => change(r.key, { start: e.target.value })} />
            <input type="time" aria-label={`Block ${i + 1}: end`} value={r.end} onChange={(e) => change(r.key, { end: e.target.value })} />
            <button type="button" className="icon-btn" aria-label={`Remove block ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows((list) => list.filter((x) => x.key !== r.key))}>
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn small" onClick={addRow}>
        <Plus size={16} aria-hidden="true" /> Add another block
      </button>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      {saved && (
        <p className="banner" role="status">
          {saved}
        </p>
      )}
      <button className="btn primary" type="submit" disabled={busy}>
        Block the time ({filled.length})
      </button>
    </form>
  );
}
