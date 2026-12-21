// Path: src/components/Timesheet.tsx   Change type: NEW
// One page to hand to a supervisor: logged hours by category for a period,
// laid out like a timesheet. It shows counts of calls and visits, never names.

import { useEffect, useMemo, useState } from "react";
import { fmtLongDate } from "../lib/dates";
import { sheetHours, timesheet } from "../lib/journal";
import { Commitment, CONTACT_LABELS, CONTACT_ORDER, TimeBlock } from "../lib/types";

interface Heading {
  name: string;
  title: string;
  organization: string;
  preparedFor: string;
}
const HEADING_KEY = "cj_timesheet_heading";
const EMPTY: Heading = { name: "", title: "", organization: "", preparedFor: "" };

function loadHeading(): Heading {
  try {
    return { ...EMPTY, ...(JSON.parse(localStorage.getItem(HEADING_KEY) ?? "{}") as Partial<Heading>) };
  } catch {
    return EMPTY;
  }
}

interface Props {
  commitments: Commitment[];
  blocks: TimeBlock[];
  from: string;
  to: string;
  categoryNames: (c: Commitment) => string[];
  tagNames: (c: Commitment) => string[];
  /** The area or category the report was narrowed to, if any. */
  filterNote: string;
  now: Date;
}

type Arrange = "category" | "tag" | "day";
const ARRANGE: { value: Arrange; label: string }[] = [
  { value: "category", label: "Category" },
  { value: "tag", label: "Tag" },
  { value: "day", label: "Day" },
];

export default function Timesheet({ commitments, blocks, from, to, categoryNames, tagNames, filterNote, now }: Props) {
  const [arrange, setArrange] = useState<Arrange>("category");
  const [heading, setHeading] = useState<Heading>(loadHeading);
  const [decimal, setDecimal] = useState(true);
  const [notes, setNotes] = useState("");
  const byTag = arrange === "tag";
  const sheet = useMemo(
    () => timesheet(commitments, blocks, from, to, byTag ? tagNames : categoryNames, now, byTag ? "No tag" : "No category"),
    [commitments, blocks, from, to, byTag, tagNames, categoryNames, now],
  );
  // By day turns the grid on its side: a row for each day (or week), a column for each category.
  const grid =
    arrange === "day"
      ? {
          corner: sheet.byWeek ? "Week" : "Day",
          columns: sheet.rows.map((r) => ({ key: r.label, top: r.label, bottom: "" })),
          rows: sheet.columns.map((col, i) => ({ label: `${col.top} ${col.bottom}`, minutes: sheet.rows.map((r) => r.minutes[i]), total: sheet.columnTotals[i] })),
          columnTotals: sheet.rows.map((r) => r.total),
        }
      : { corner: byTag ? "Tag" : "Category", columns: sheet.columns, rows: sheet.rows, columnTotals: sheet.columnTotals };
  const one = byTag ? "tag" : "category";

  const change = (patch: Partial<Heading>) => {
    const next = { ...heading, ...patch };
    setHeading(next);
    try {
      localStorage.setItem(HEADING_KEY, JSON.stringify(next));
    } catch {
      // The heading still shows for this visit; it just won't be remembered.
    }
  };

  // A timesheet is wide: print it sideways. Removed again when leaving this layout.
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = "@page { size: letter landscape; margin: 12mm; }";
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const hours = (m: number) => sheetHours(m, decimal);
  const contactKinds = CONTACT_ORDER.filter((kind) => sheet.contacts[kind]);
  const who = [heading.name, heading.title].filter(Boolean).join(", ");

  return (
    <section className="ts" aria-label="Timesheet">
      <div className="no-print controls">
        <div className="field-row">
          <label className="field grow">
            <span>Name</span>
            <input type="text" value={heading.name} maxLength={80} onChange={(e) => change({ name: e.target.value })} />
          </label>
          <label className="field grow">
            <span>Title</span>
            <input type="text" value={heading.title} maxLength={80} onChange={(e) => change({ title: e.target.value })} />
          </label>
        </div>
        <div className="field-row">
          <label className="field grow">
            <span>Organization</span>
            <input type="text" value={heading.organization} maxLength={100} onChange={(e) => change({ organization: e.target.value })} />
          </label>
          <label className="field grow">
            <span>Prepared for</span>
            <input type="text" value={heading.preparedFor} maxLength={80} onChange={(e) => change({ preparedFor: e.target.value })} />
          </label>
        </div>
        <label className="field">
          <span>Notes to print under the table (optional)</span>
          <textarea rows={2} value={notes} maxLength={1200} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <div className="field">
          <span id="ts-arrange">Arrange the rows by</span>
          <div className="segmented block three" role="group" aria-labelledby="ts-arrange">
            {ARRANGE.map((a) => (
              <button key={a.value} type="button" className={arrange === a.value ? "seg on" : "seg"} aria-pressed={arrange === a.value} onClick={() => setArrange(a.value)}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
        <label className="check-row">
          <input type="checkbox" checked={decimal} onChange={(e) => setDecimal(e.target.checked)} />
          <span>Show hours as decimals (1.25) instead of hours and minutes (1:15)</span>
        </label>
        <p className="muted small note">The heading is remembered on this device. The page shows counts of calls and visits, never names or notes.</p>
      </div>

      <div className="ts-page">
        <header className="ts-head">
          <div>
            <h2 className="ts-title">Timesheet</h2>
            <p className="ts-period">
              {fmtLongDate(from)} to {fmtLongDate(to)}
              {filterNote ? ` · ${filterNote}` : ""}
            </p>
          </div>
          <div className="ts-who">
            {who && <strong>{who}</strong>}
            {heading.organization && <span>{heading.organization}</span>}
            {heading.preparedFor && <span>Prepared for {heading.preparedFor}</span>}
          </div>
        </header>

        {sheet.total === 0 ? (
          <p className="empty">No time was logged in this period.</p>
        ) : (
          <>
            <div className="sheet-scroll">
              <table className="ts-table">
                <thead>
                  <tr>
                    <th scope="col" className="ts-label">
                      {grid.corner}
                    </th>
                    {grid.columns.map((col) => (
                      <th key={col.key} scope="col">
                        {col.top}
                        {col.bottom && <span>{col.bottom}</span>}
                      </th>
                    ))}
                    <th scope="col">Total</th>
                    <th scope="col">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {grid.rows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row" className="ts-label">
                        {row.label}
                      </th>
                      {row.minutes.map((m, i) => (
                        <td key={grid.columns[i].key}>{hours(m)}</td>
                      ))}
                      <td className="ts-strong">{hours(row.total)}</td>
                      <td>{Math.round((row.total / sheet.total) * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" className="ts-label">
                      Total hours
                    </th>
                    {grid.columnTotals.map((m, i) => (
                      <td key={grid.columns[i].key} className="ts-strong">
                        {hours(m)}
                      </td>
                    ))}
                    <td className="ts-strong">{hours(sheet.total)}</td>
                    <td>100%</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <dl className="ts-facts">
              <div>
                <dt>Total hours</dt>
                <dd>{hours(sheet.total)}</dd>
              </div>
              <div>
                <dt>Days with time logged</dt>
                <dd>{sheet.daysWithTime}</dd>
              </div>
              <div>
                <dt>Entries</dt>
                <dd>{sheet.entries}</dd>
              </div>
              {contactKinds.map((kind) => (
                <div key={kind}>
                  <dt>{CONTACT_LABELS[kind]}s</dt>
                  <dd>{sheet.contacts[kind]}</dd>
                </div>
              ))}
            </dl>
          </>
        )}

        {notes.trim() && (
          <div className="ts-notes">
            <strong>Notes</strong>
            <p>{notes}</p>
          </div>
        )}

        <p className="ts-fine">
          Hours are time logged in the journal{sheet.byWeek ? ", shown by week (Sunday to Saturday)" : ""}. An entry with more than one {one} is divided evenly
          between them.{decimal ? " Each figure is rounded to the nearest hundredth of an hour; totals are added before rounding." : ""}
        </p>

        <div className="ts-sign">
          <div>
            <span />
            Prepared by {heading.name || ""}
          </div>
          <div>
            <span />
            Date
          </div>
          <div>
            <span />
            Reviewed by {heading.preparedFor || ""}
          </div>
          <div>
            <span />
            Date
          </div>
        </div>
      </div>
    </section>
  );
}
