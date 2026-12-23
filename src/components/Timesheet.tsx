// Path: src/components/Timesheet.tsx   Change type: NEW
// One page to hand to a supervisor: a list of logged time for a period, with
// the date, what it was, and the hours, grouped and subtotaled by category,
// tag or day. Narrowed to one category, it reports that category alone.

import { useEffect, useMemo, useState } from "react";
import { fmtClock, fmtLongDate, fmtShortDate } from "../lib/dates";
import { groupSheet, SheetArrange, SheetFocus, sheetHours, SheetLine, sheetLines } from "../lib/journal";
import { ANY_LABEL, Commitment, CONTACT_LABELS, CONTACT_ORDER, ContactType, KIND_WORDS, labelText, TimeBlock } from "../lib/types";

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

const ARRANGE: { value: SheetArrange; label: string }[] = [
  { value: "category", label: "Purpose" },
  { value: "subcategory", label: "Part of my job" },
  { value: "day", label: "Day" },
  { value: "tag", label: "Activity" },
];

interface Props {
  /** Entries already narrowed to the chosen area. */
  commitments: Commitment[];
  blocks: TimeBlock[];
  from: string;
  to: string;
  categoryNames: (c: Commitment) => string[];
  tagNames: (c: Commitment) => string[];
  subcategoryNames: (c: Commitment) => string[];
  /** The one category, subcategory or tag being reported on, if the report was narrowed to one. */
  focus: SheetFocus | null;
  areaNote: string;
  now: Date;
}

export default function Timesheet({ commitments, blocks, from, to, categoryNames, tagNames, subcategoryNames, focus, areaNote, now }: Props) {
  const [heading, setHeading] = useState<Heading>(loadHeading);
  const [arrange, setArrange] = useState<SheetArrange>("category");
  const [decimal, setDecimal] = useState(true);
  const [showNames, setShowNames] = useState(false);
  const [notes, setNotes] = useState("");

  const lines = useMemo(
    () => sheetLines(commitments, blocks, from, to, categoryNames, tagNames, now, subcategoryNames),
    [commitments, blocks, from, to, categoryNames, tagNames, now, subcategoryNames],
  );
  const groups = useMemo(() => groupSheet(lines, arrange, focus), [lines, arrange, focus]);
  const total = groups.reduce((sum, g) => sum + g.minutes, 0);

  // Counts for the line of facts: entries, days, and each kind of contact. No names.
  const facts = useMemo(() => {
    const seen = new Map<string, SheetLine>();
    for (const g of groups) for (const { line } of g.lines) seen.set(line.commitment.id, line);
    const contacts: Partial<Record<ContactType, number>> = {};
    for (const line of seen.values()) {
      const kind = line.commitment.contact_type;
      if (kind) contacts[kind] = (contacts[kind] ?? 0) + 1;
    }
    return { entries: seen.size, days: new Set(groups.flatMap((g) => g.lines.map((l) => l.line.day))).size, contacts };
  }, [groups]);

  const change = (patch: Partial<Heading>) => {
    const next = { ...heading, ...patch };
    setHeading(next);
    try {
      localStorage.setItem(HEADING_KEY, JSON.stringify(next));
    } catch {
      // The heading still shows for this visit; it just won't be remembered.
    }
  };

  // Print upright on letter paper. Removed again when leaving this layout.
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = "@page { size: letter portrait; margin: 14mm; }";
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const hours = (m: number) => sheetHours(m, decimal) || (decimal ? "0.00" : "0:00");
  const who = [heading.name, heading.title].filter(Boolean).join(", ");

  /** What an entry was, without the person's name unless asked for. */
  const describe = (c: Commitment) => {
    if (!c.contact_type) return c.title;
    const about = /\(([^()]*)\)\s*$/.exec(c.title)?.[1];
    return `${CONTACT_LABELS[c.contact_type]}${showNames && c.person ? ` with ${c.person}` : ""}${about ? `: ${about}` : ""}`;
  };
  // Only the category (or tag) being reported on is shown; otherwise all the entry carries.
  const categoriesOf = (line: SheetLine) => (focus?.kind === "category" ? focus.name : [...line.categories].sort().join(", "));
  const subcategoriesOf = (line: SheetLine) => (focus?.kind === "subcategory" ? focus.name : [...line.subcategories].sort().join(", "));
  const tagsOf = (line: SheetLine) => (focus?.kind === "tag" ? focus.name : [...line.tags].sort().join(", "));

  const byDay = arrange === "day";
  const showCategory = arrange !== "category" && !(focus?.kind === "category");
  const showTags = arrange !== "tag" && !(focus?.kind === "tag");
  // Subcategories get a column only when some entry on the page has one.
  const showSub = arrange !== "subcategory" && !(focus?.kind === "subcategory") && lines.some((l) => l.subcategories.length > 0);
  const columns = 3 + (byDay ? 0 : 1) + (showCategory ? 1 : 0) + (showSub ? 1 : 0) + (showTags ? 1 : 0);
  const subject = focus ? `${focus.kind.charAt(0).toUpperCase()}${focus.kind.slice(1)}: ${focus.name}` : "";
  const shared = groups.some((g) => g.lines.some((l) => Math.abs(l.minutes - l.line.minutes) > 0.01));

  return (
    <section className="ts" aria-label="Timesheet">
      <div className="no-print controls">
        <div className="field">
          <span id="ts-arrange">Sort and subtotal by</span>
          <div className="segmented block" role="group" aria-labelledby="ts-arrange">
            {ARRANGE.map((a) => (
              <button key={a.value} type="button" className={arrange === a.value ? "seg on" : "seg"} aria-pressed={arrange === a.value} onClick={() => setArrange(a.value)}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
        <p className="muted small note">
          {focus
            ? `Reporting on ${focus.name} only. Choose “All” under “${ANY_LABEL}” above to report on everything.`
            : `To report on one alone, choose it under “${ANY_LABEL}” above.`}
        </p>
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
          <span>Notes to print under the list (optional)</span>
          <textarea rows={2} value={notes} maxLength={1200} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <label className="check-row">
          <input type="checkbox" checked={decimal} onChange={(e) => setDecimal(e.target.checked)} />
          <span>Show hours as decimals (1.25) instead of hours and minutes (1:15)</span>
        </label>
        <label className="check-row">
          <input type="checkbox" checked={showNames} onChange={(e) => setShowNames(e.target.checked)} />
          <span>Show who each call or visit was with</span>
        </label>
        <p className="muted small note">
          Calls and visits print by kind, without the person's name, unless you tick the box. Other entries print as you titled them. Notes are never printed.
        </p>
      </div>

      <div className="ts-page">
        <header className="ts-head">
          <div>
            <h2 className="ts-title">Timesheet</h2>
            <p className="ts-period">
              {fmtLongDate(from)} to {fmtLongDate(to)}
            </p>
            {(subject || areaNote) && <p className="ts-period ts-subject">{[subject, areaNote && `Area: ${areaNote}`].filter(Boolean).join(" · ")}</p>}
          </div>
          <div className="ts-who">
            {who && <strong>{who}</strong>}
            {heading.organization && <span>{heading.organization}</span>}
            {heading.preparedFor && <span>Prepared for {heading.preparedFor}</span>}
          </div>
        </header>

        {groups.length === 0 ? (
          <p className="empty">No time was logged for this in the period.</p>
        ) : (
          <>
            <table className="ts-table ts-list">
              <thead>
                <tr>
                  {!byDay && <th scope="col" className="ts-date">Date</th>}
                  <th scope="col" className="ts-time">Time</th>
                  <th scope="col" className="ts-label">Description</th>
                  {showCategory && <th scope="col" className="ts-label">Purpose</th>}
                  {showSub && <th scope="col" className="ts-label">Part of my job</th>}
                  {showTags && <th scope="col" className="ts-label">Activity</th>}
                  <th scope="col">Hours</th>
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group.label}>
                  <tr className="ts-group">
                    <th scope="colgroup" colSpan={columns - 1} className="ts-label">
                      {byDay ? fmtLongDate(group.label) : labelText(group.label)}
                    </th>
                    <td className="ts-strong">{hours(group.minutes)}</td>
                  </tr>
                  {group.lines.map(({ line, minutes }) => (
                    <tr key={`${group.label}-${line.key}`}>
                      {!byDay && <td className="ts-date">{fmtShortDate(line.day)}</td>}
                      <td className="ts-time">
                        {fmtClock(line.start.toISOString())} to {fmtClock(line.end.toISOString())}
                      </td>
                      <td className="ts-label">{describe(line.commitment)}</td>
                      {showCategory && <td className="ts-label">{categoriesOf(line)}</td>}
                      {showSub && <td className="ts-label">{subcategoriesOf(line)}</td>}
                      {showTags && <td className="ts-label">{tagsOf(line)}</td>}
                      <td>{hours(minutes)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
              <tfoot>
                <tr>
                  <th scope="row" colSpan={columns - 1} className="ts-label">
                    Total hours
                  </th>
                  <td className="ts-strong">{hours(total)}</td>
                </tr>
              </tfoot>
            </table>

            <dl className="ts-facts">
              <div>
                <dt>Total hours</dt>
                <dd>{hours(total)}</dd>
              </div>
              <div>
                <dt>Days</dt>
                <dd>{facts.days}</dd>
              </div>
              <div>
                <dt>Entries</dt>
                <dd>{facts.entries}</dd>
              </div>
              {CONTACT_ORDER.filter((kind) => facts.contacts[kind]).map((kind) => (
                <div key={kind}>
                  <dt>{CONTACT_LABELS[kind]}s</dt>
                  <dd>{facts.contacts[kind]}</dd>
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

        {shared && (
          <p className="ts-fine">
            Where an entry served more than one {KIND_WORDS[focus ? focus.kind : arrange === "day" ? "category" : arrange].one}, its time is divided evenly between them, so the hours shown can be
            less than the clock time.
          </p>
        )}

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
