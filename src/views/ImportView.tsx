// Path: src/views/ImportView.tsx   Change type: REPLACEMENT (the Outlook screen: send out and bring in)
// Bring in a calendar file exported from Outlook. Nothing is saved until Import is pressed.

import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { addDays, fmtClock, fmtShortDate, localDateStr } from "../lib/dates";
import { ImportedEvent, parseIcs } from "../lib/icsImport";
import OutlookExport from "../components/OutlookExport";
import { useLedger } from "../lib/store";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_EVENTS = 500;

export default function ImportView({ onBack }: { onBack: () => void }) {
  const ledger = useLedger();
  const today = localDateStr();
  const [events, setEvents] = useState<ImportedEvent[]>([]);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [areaId, setAreaId] = useState(ledger.areas[0]?.id ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"export" | "import">("export");

  const already = new Set(ledger.commitments.map((c) => c.external_uid).filter(Boolean));

  const read = async (file: File | undefined) => {
    setMessage(null);
    setProblem(null);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return setProblem("That file is over 5 MB. Export a shorter date range from Outlook.");
    const found = parseIcs(await file.text());
    if (found.length === 0) return setProblem("No calendar events were found in that file.");
    // Recent and upcoming events first in mind: the last 30 days onward are ticked.
    const from = addDays(today, -30);
    const shown = found.slice(-MAX_EVENTS);
    setEvents(shown);
    setChosen(new Set(shown.filter((e) => e.day >= from && !already.has(e.uid)).map((e) => e.uid)));
    if (found.length > MAX_EVENTS) setProblem(`That file has ${found.length} events. Showing the latest ${MAX_EVENTS}.`);
  };

  const toggle = (uid: string) =>
    setChosen((set) => {
      const next = new Set(set);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });

  const run = async () => {
    setBusy(true);
    const result = await ledger.importEvents(events.filter((e) => chosen.has(e.uid)), areaId || null);
    setBusy(false);
    if (!result) return;
    setMessage(
      `Imported ${result.imported}.${result.skipped > 0 ? ` Skipped ${result.skipped} already in the journal.` : ""} They are marked as already in Outlook.`,
    );
    setEvents([]);
    setChosen(new Set());
  };

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">Calendar files, both ways</div>
          <h1>Outlook</h1>
        </div>
        <button className="btn small" onClick={onBack}>
          <ChevronLeft size={18} aria-hidden="true" /> Back
        </button>
      </header>

      <div className="segmented two block" role="group" aria-label="Direction">
        <button className={mode === "export" ? "seg on" : "seg"} aria-pressed={mode === "export"} onClick={() => setMode("export")}>
          Send to Outlook
        </button>
        <button className={mode === "import" ? "seg on" : "seg"} aria-pressed={mode === "import"} onClick={() => setMode("import")}>
          Bring in from Outlook
        </button>
      </div>

      {mode === "export" ? (
        <OutlookExport />
      ) : (
        <>

      <p className="muted">
        In Outlook, save your calendar as an .ics file for the dates you want, then choose it here. Timed events become appointments and all-day events
        become milestones. Times are read as the clock time on this device.
      </p>
      <label className="field">
        <span>Calendar file (.ics)</span>
        <input type="file" accept=".ics,text/calendar" onChange={(e) => {
            void read(e.target.files?.[0]);
            e.target.value = ""; // so choosing the same file again is noticed
          }}
        />
      </label>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      {message && (
        <p className="banner" role="status">
          {message}
        </p>
      )}

      {events.length > 0 && (
        <>
          <div className="field-row">
            <label className="field half">
              <span>Put them in area</span>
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
          <div className="sheet-actions">
            <button className="btn small" onClick={() => setChosen(new Set(events.filter((e) => !already.has(e.uid)).map((e) => e.uid)))}>
              Tick all
            </button>
            <button className="btn small" onClick={() => setChosen(new Set())}>
              Untick all
            </button>
          </div>
          <ul className="list">
            {events.map((e) => {
              const have = already.has(e.uid);
              return (
                <li key={e.uid} className="row">
                  <label className="row-main import-row">
                    <input type="checkbox" checked={chosen.has(e.uid)} disabled={have} onChange={() => toggle(e.uid)} />
                    <span className="row-time">
                      {fmtShortDate(e.day)}
                      <span>{e.allDay || !e.start ? "all day" : fmtClock(e.start.toISOString())}</span>
                    </span>
                    <span className="row-text">
                      <span className="row-title regular">{e.title}</span>
                      <span className="row-meta">
                        {[e.location, e.lastDay ? `through ${fmtShortDate(e.lastDay)}` : "", e.repeats ? "repeats in Outlook: first one only" : "", have ? "already in the journal" : ""]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <button className="btn primary" disabled={busy || chosen.size === 0} onClick={() => void run()}>
            {busy ? "Importing…" : `Import ${chosen.size}`}
          </button>
        </>
      )}
        </>
      )}
    </div>
  );
}
