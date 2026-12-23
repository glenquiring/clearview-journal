// Path: src/components/OutlookExport.tsx   Change type: NEW
// Send many entries to Outlook at once: pick dates and kinds, download one
// calendar file, open it in Outlook. Needs no connection to Microsoft 365.

import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { isoToLocalDate, addDays, fmtClock, fmtShortDate, localDateStr } from "../lib/dates";
import { commitmentDate, nextPlanned } from "../lib/ledger";
import { downloadIcs, OutlookEvent, toIcsMany, toOutlookEvent } from "../lib/outlook";
import { useLedger } from "../lib/store";
import { Commitment } from "../lib/types";

const MAX_EVENTS = 500;
type Kind = "appointment" | "milestone" | "task";
const KIND_CHOICES: { kind: Kind; label: string }[] = [
  { kind: "appointment", label: "Appointments" },
  { kind: "milestone", label: "Milestones" },
  { kind: "task", label: "Tasks with a due date" },
];

export default function OutlookExport() {
  const ledger = useLedger();
  const today = localDateStr();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 30));
  const [kinds, setKinds] = useState<Set<Kind>>(new Set(["appointment", "milestone"]));
  const [areaId, setAreaId] = useState("");
  const [unsentOnly, setUnsentOnly] = useState(true);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<string | null>(null);

  const candidates = useMemo(() => {
    const rows: { c: Commitment; event: OutlookEvent; day: string }[] = [];
    if (!from || !to || from > to) return rows;
    for (const c of ledger.commitments) {
      if (!kinds.has(c.kind as Kind)) continue;
      if (areaId && c.area_id !== areaId) continue;
      if (unsentOnly && c.sent_to_outlook_at) continue;
      const planned = nextPlanned(ledger.blocks, c.id);
      if (c.kind === "task" && (c.done || (!c.due_date && !planned))) continue;
      const event = toOutlookEvent(c, planned);
      if (!event) continue;
      const day = planned ? isoToLocalDate(planned.starts_at) : commitmentDate(c, ledger.blocks);
      if (day < from || day > to) continue;
      rows.push({ c, event, day });
    }
    return rows.sort((a, b) => a.event.start.getTime() - b.event.start.getTime()).slice(0, MAX_EVENTS);
  }, [ledger.commitments, ledger.blocks, from, to, kinds, areaId, unsentOnly]);

  const chosen = candidates.filter((r) => !skipped.has(r.c.id));
  const toggleKind = (kind: Kind) =>
    setKinds((set) => {
      const next = new Set(set);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });
  const toggleRow = (id: string) =>
    setSkipped((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const download = async () => {
    if (chosen.length === 0) return;
    downloadIcs(toIcsMany(chosen.map((r) => r.event)), `journal-to-outlook-${from}-to-${to}.ics`);
    const count = chosen.length;
    const marked = await ledger.markManySentToOutlook(chosen.map((r) => r.c.id));
    setMessage(`Downloaded ${count} ${count === 1 ? "entry" : "entries"}.${marked ? " They are now marked as sent." : ""} Open the file in Outlook to add them.`);
  };

  return (
    <>
      <p className="muted">
        Choose what to send, download one calendar file, and open it in Outlook. The journal can't write to your work calendar directly, so the last step is
        yours.
      </p>
      <div className="field-row">
        <label className="field grow">
          <span>From</span>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field grow">
          <span>To</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="field full">
          <span>Area</span>
          <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            <option value="">All areas</option>
            {ledger.areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="check-group" role="group" aria-label="What to send">
        {KIND_CHOICES.map(({ kind, label }) => (
          <label key={kind} className="check-row">
            <input type="checkbox" checked={kinds.has(kind)} onChange={() => toggleKind(kind)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <label className="check-row">
        <input type="checkbox" checked={unsentOnly} onChange={(e) => setUnsentOnly(e.target.checked)} />
        <span>Only what hasn't been sent to Outlook yet (avoids duplicates there)</span>
      </label>

      {from > to && (
        <p className="form-error" role="alert">
          The “To” date is before the “From” date.
        </p>
      )}
      {message && (
        <p className="banner" role="status">
          {message}
        </p>
      )}

      <button className="btn primary" disabled={chosen.length === 0} onClick={() => void download()}>
        <Download size={18} aria-hidden="true" /> Download calendar file ({chosen.length})
      </button>

      {candidates.length === 0 ? (
        <p className="empty">Nothing to send for these choices.</p>
      ) : (
        <ul className="list" aria-label="Entries to send">
          {candidates.map(({ c, event, day }) => (
            <li key={c.id} className="row">
              <label className="row-main import-row">
                <input type="checkbox" checked={!skipped.has(c.id)} onChange={() => toggleRow(c.id)} />
                <span className="row-time">
                  {fmtShortDate(day)}
                  <span>{event.allDay ? "all day" : fmtClock(event.start.toISOString())}</span>
                </span>
                <span className="row-text">
                  <span className="row-title regular">{c.title}</span>
                  <span className="row-meta">
                    {[c.kind === "task" ? "task due" : c.kind, c.location, c.sent_to_outlook_at ? "sent before" : ""].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {candidates.length === MAX_EVENTS && <p className="muted small note">Showing the first {MAX_EVENTS}. Shorten the dates to send the rest.</p>}

      <details className="help-howto">
        <summary>How to open the file in Outlook</summary>
        <p>
          <strong>Outlook on the web or new Outlook:</strong> Calendar, then “Add calendar”, then “Upload from file”. Choose the downloaded file and the
          calendar to add it to.
        </p>
        <p>
          <strong>Classic Outlook on Windows:</strong> File, “Open &amp; Export”, “Import/Export”, then “Import an iCalendar (.ics) file”, and choose “Import”.
        </p>
        <p>Outlook may add an event a second time if the same file is opened twice. Keeping “Only what hasn't been sent” ticked avoids that.</p>
      </details>
    </>
  );
}
