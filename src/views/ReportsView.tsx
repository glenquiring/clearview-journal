// Path: src/views/ReportsView.tsx   Change type: NEW
// Reports for any range of dates. Every figure is added up from the ledger when the screen is drawn.

import { Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { fmtDuration, fmtLongDate, fmtShortDate, localDateStr } from "../lib/dates";
import { fmtMoney, sumCents, totalsBy } from "../lib/expenses";
import { useNow } from "../lib/now";
import { DateRange, expensesInRange, Preset, PRESET_LABELS, presetRange, share, taskReport, CategoryRow, TimeRow, timeReport } from "../lib/reports";
import Timesheet from "../components/Timesheet";
import WordHelp from "../components/WordHelp";
import { useLedger } from "../lib/store";
import { ANY_LABEL, Commitment, ExpenseLine, KIND_WORDS, LABEL_KINDS, labelText, STATUS_LABELS } from "../lib/types";

const PRESETS: Preset[] = ["today", "this_week", "last_week", "this_month", "last_month", "this_year", "fiscal_year", "custom"];

export default function ReportsView() {
  const ledger = useLedger();
  const { commitments, blocks, links, tags, areas, expenses, categories } = ledger;
  const now = useNow(false);
  const today = localDateStr(now);
  const [preset, setPreset] = useState<Preset>("this_month");
  const [custom, setCustom] = useState<DateRange>({ from: today, to: today });
  const [areaId, setAreaId] = useState("");
  const [tagId, setTagId] = useState("");
  const [detailed, setDetailed] = useState(false);
  const [sheet, setSheet] = useState(false);

  const range = preset === "custom" ? custom : presetRange(preset, today);
  const valid = range.from !== "" && range.to !== "" && range.from <= range.to;
  const filters = useMemo(() => ({ areaId, tagId }), [areaId, tagId]);

  const lookups = useMemo(() => {
    const areaById = new Map(areas.map((a) => [a.id, a.name]));
    const tagById = new Map(tags.filter((t) => t.kind === "tag").map((t) => [t.id, t.name]));
    const subById = new Map(tags.filter((t) => t.kind === "subcategory").map((t) => [t.id, t.name]));
    const categoryById = new Map(tags.filter((t) => t.kind === "category").map((t) => [t.id, t.name]));
    const tagIdsOf = new Map<string, string[]>();
    for (const l of links) tagIdsOf.set(l.commitment_id, [...(tagIdsOf.get(l.commitment_id) ?? []), l.tag_id]);
    return {
      areaName: (c: Commitment) => (c.area_id && areaById.get(c.area_id)) || "",
      tagNames: (c: Commitment) => (tagIdsOf.get(c.id) ?? []).map((id) => tagById.get(id)).filter((n): n is string => Boolean(n)),
      categoryNames: (c: Commitment) => (tagIdsOf.get(c.id) ?? []).map((id) => categoryById.get(id)).filter((n): n is string => Boolean(n)),
      subcategoryNames: (c: Commitment) => (tagIdsOf.get(c.id) ?? []).map((id) => subById.get(id)).filter((n): n is string => Boolean(n)),
      hasTag: (c: Commitment, id: string) => (tagIdsOf.get(c.id) ?? []).includes(id),
      lineArea: (l: ExpenseLine) => (l.area_id && areaById.get(l.area_id)) || "No area",
    };
  }, [areas, tags, links]);

  const time = useMemo(
    () => timeReport(commitments, blocks, { from: range.from, to: range.to }, filters, lookups, now),
    [commitments, blocks, range.from, range.to, filters, lookups, now]);
  // The same time, counted by subcategory instead of category.
  const subcategoryRows = useMemo(
    () =>
      timeReport(commitments, blocks, { from: range.from, to: range.to }, filters, { ...lookups, categoryNames: lookups.subcategoryNames }, now).byCategory.map((r) =>
        r.label === "No category" ? { ...r, label: "No subcategory" } : r,
      ),
    [commitments, blocks, range.from, range.to, filters, lookups, now],
  );
  const tasks = taskReport(commitments, range, filters, lookups, today);
  const lines = expensesInRange(expenses, range, filters);
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const byCategory = totalsBy(lines, (l) => (l.category_id && categoryName.get(l.category_id)) || "No category");
  const byArea = totalsBy(lines, lookups.lineArea);
  const byStatus = totalsBy(lines, (l) => (l.status ? STATUS_LABELS[l.status] : "Organization card"));
  const filterNote = [areaId && areas.find((a) => a.id === areaId)?.name, tagId && tags.find((t) => t.id === tagId)?.name].filter(Boolean).join(" · ");

  const focusTag = tagId ? tags.find((t) => t.id === tagId) : undefined;
  const sheetFocus = focusTag ? { kind: focusTag.kind, name: focusTag.name } : null;

  return (
    <div className={sheet ? "today report sheet-mode" : "today report"}>
      <header className="day-head">
        <div>
          <div className="eyebrow">
            {valid ? `${fmtLongDate(range.from)} to ${fmtLongDate(range.to)}` : "Pick a start and an end date"}
            {filterNote ? ` · ${filterNote}` : ""}
          </div>
          <h1>Report</h1>
        </div>
        <div className="day-nav no-print">
          <button className="btn small primary" onClick={() => window.print()}>
            <Printer size={16} aria-hidden="true" /> Print
          </button>
        </div>
      </header>

      <div className="no-print controls">
        <div className="chips" role="group" aria-label="Dates">
          {PRESETS.map((p) => (
            <button key={p} className={preset === p ? "chip on" : "chip plain"} aria-pressed={preset === p} onClick={() => setPreset(p)}>
              {PRESET_LABELS[p]}
            </button>
          ))}
        </div>
        <div className="field-row">
          {preset === "custom" && (
            <>
              <label className="field half">
                <span>From</span>
                <input type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
              </label>
              <label className="field half">
                <span>To</span>
                <input type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
              </label>
            </>
          )}
          <label className="field half">
            <span>Area</span>
            <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              <option value="">All areas</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field half">
            <span>{ANY_LABEL}</span>
            <select value={tagId} onChange={(e) => setTagId(e.target.value)}>
              <option value="">All</option>
              {LABEL_KINDS.map((kind) => {
                const group = tags.filter((t) => t.kind === kind);
                return group.length === 0 ? null : (
                  <optgroup key={kind} label={KIND_WORDS[kind].title}>
                    {group.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </label>
        </div>
        <div className="segmented block three" role="group" aria-label="Layout">
          <button className={!sheet && !detailed ? "seg on" : "seg"} aria-pressed={!sheet && !detailed} onClick={() => { setSheet(false); setDetailed(false); }}>
            Summary
          </button>
          <button className={!sheet && detailed ? "seg on" : "seg"} aria-pressed={!sheet && detailed} onClick={() => { setSheet(false); setDetailed(true); }}>
            Detailed
          </button>
          <button className={sheet ? "seg on" : "seg"} aria-pressed={sheet} onClick={() => setSheet(true)}>
            Timesheet
          </button>
        </div>
      </div>

      {valid && sheet && (
        <Timesheet
          commitments={commitments.filter((c) => !areaId || c.area_id === areaId)}
          blocks={blocks}
          from={range.from}
          to={range.to}
          categoryNames={lookups.categoryNames}
          tagNames={lookups.tagNames}
          subcategoryNames={lookups.subcategoryNames}
          focus={sheetFocus}
          areaNote={(areaId && areas.find((a) => a.id === areaId)?.name) || ""}
          now={now}
        />
      )}

      {valid && !sheet && (
        <>
          <section aria-label="Time">
            <h2>Time</h2>
            <div className="stat-row">
              <div className="stat">
                <span className="row-meta">Planned</span>
                <strong>{fmtDuration(time.plannedMinutes)}</strong>
              </div>
              <div className="stat">
                <span className="row-meta">Actual</span>
                <strong>{fmtDuration(time.actualMinutes)}</strong>
              </div>
              <div className="stat">
                <span className="row-meta">Difference</span>
                <strong>
                  {time.actualMinutes >= time.plannedMinutes ? "+" : "−"}
                  {fmtDuration(Math.abs(time.actualMinutes - time.plannedMinutes))}
                </strong>
              </div>
            </div>
            <TimeTable title="By area" rows={time.byArea} />
            <CategoryTable rows={time.byCategory} />
            <CategoryTable rows={subcategoryRows} title="By part of my job" column="Part of my job" />
            <TimeTable title="By activity" rows={time.byTag} note="An entry with several activities is counted under each." />
            <TimeTable title="By person" rows={time.byPerson} />
            {detailed && time.entries.length > 0 && (
              <>
                <h3>Entries</h3>
                <table className="report-table">
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Entry</th>
                      <th scope="col" className="num">Planned</th>
                      <th scope="col" className="num">Actual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {time.entries.map((e) => (
                      <tr key={`${e.day}-${e.title}`}>
                        <td>{fmtShortDate(e.day)}</td>
                        <td>
                          {e.title}
                          <span className="row-meta">{[e.area, e.person].filter(Boolean).join(" · ")}</span>
                        </td>
                        <td className="num">{e.plannedMinutes ? fmtDuration(e.plannedMinutes) : ""}</td>
                        <td className="num">{e.actualMinutes ? fmtDuration(e.actualMinutes) : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </section>

          <section aria-label="Tasks">
            <h2>Tasks</h2>
            <div className="stat-row four">
              <div className="stat">
                <span className="row-meta">Created</span>
                <strong>{tasks.created}</strong>
              </div>
              <div className="stat">
                <span className="row-meta">Completed</span>
                <strong>{tasks.completed}</strong>
              </div>
              <div className="stat">
                <span className="row-meta">Of those created, done</span>
                <strong>{tasks.completionRate === null ? "–" : `${Math.round(tasks.completionRate * 100)}%`}</strong>
              </div>
              <div className="stat">
                <span className="row-meta">Open now · overdue</span>
                <strong>
                  {tasks.openNow} · {tasks.overdueNow}
                </strong>
              </div>
            </div>
          </section>

          <section aria-label="Expenses">
            <h2>Expenses</h2>
            {lines.length === 0 ? (
              <p className="empty">No expenses in these dates.</p>
            ) : (
              <>
                <div className="stat-row">
                  <div className="stat">
                    <span className="row-meta">Total</span>
                    <strong>{fmtMoney(sumCents(lines))}</strong>
                  </div>
                  <div className="stat">
                    <span className="row-meta">Lines</span>
                    <strong>{lines.length}</strong>
                  </div>
                </div>
                <MoneyTable title="By category" rows={byCategory} />
                <MoneyTable title="By area" rows={byArea} />
                <MoneyTable title="By status" rows={byStatus} />
                {detailed && (
                  <>
                    <h3>Lines</h3>
                    <table className="report-table">
                      <thead>
                        <tr>
                          <th scope="col">Date</th>
                          <th scope="col">Paid to</th>
                          <th scope="col" className="num">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...lines].sort((a, b) => a.spent_on.localeCompare(b.spent_on)).map((l) => (
                          <tr key={l.id}>
                            <td>{fmtShortDate(l.spent_on)}</td>
                            <td>
                              {l.payee}
                              <span className="row-meta">{(l.category_id && categoryName.get(l.category_id)) || ""}</span>
                            </td>
                            <td className="num">{fmtMoney(l.total_cents)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </>
            )}
            {tagId && <p className="muted small">Expense lines have no purpose or activity, so that choice does not apply to them.</p>}
          </section>

          <p className="muted small">
            Added up from the journal on {fmtLongDate(today)}. Covers open entries and the past 13 months; entries in hidden areas are left out.
          </p>
        </>
      )}
    </div>
  );
}

function CategoryTable({ rows, title = "By purpose", column = "Purpose" }: { rows: CategoryRow[]; title?: string; column?: string }) {
  const total = rows.reduce((sum, r) => sum + r.allocatedMinutes, 0);
  // A table that is all "none" says nothing: leave it out until a label is in use.
  if (total === 0 || rows.every((r) => r.label.startsWith("No "))) return null;
  return (
    <>
      <h3>{title}</h3>
      <table className="report-table">
        <thead>
          <tr>
            <th scope="col">{column}</th>
            <th scope="col" className="num">Counted in full</th>
            <th scope="col" className="num">Split evenly</th>
            <th scope="col" className="num">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>
                {labelText(r.label)}
                <span className="bars" aria-hidden="true">
                  <span className="bar-actual" style={{ width: `${Math.round((r.allocatedMinutes / total) * 100)}%` }} />
                </span>
              </td>
              <td className="num">{fmtDuration(Math.round(r.touchedMinutes))}</td>
              <td className="num">{fmtDuration(Math.round(r.allocatedMinutes))}</td>
              <td className="num">{Math.round((r.allocatedMinutes / total) * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small note">
        Actual time only. An entry can count toward more than one {column.toLowerCase()}. <WordHelp words={["Counted in full", "Split evenly"]} />
      </p>
    </>
  );
}

function TimeTable({ title, rows, note }: { title: string; rows: TimeRow[]; note?: string }) {
  if (rows.length === 0) return null;
  const top = Math.max(...rows.map((r) => Math.max(r.plannedMinutes, r.actualMinutes)));
  return (
    <>
      <h3>{title}</h3>
      <table className="report-table">
        <thead>
          <tr>
            <th scope="col">{title.replace("By ", "").replace(/^./, (c) => c.toUpperCase())}</th>
            <th scope="col" className="num">Planned</th>
            <th scope="col" className="num">Actual</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>
                {labelText(r.label)}
                <span className="bars" aria-hidden="true">
                  <span className="bar-plan" style={{ width: `${share(r.plannedMinutes, top)}%` }} />
                  <span className="bar-actual" style={{ width: `${share(r.actualMinutes, top)}%` }} />
                </span>
              </td>
              <td className="num">{fmtDuration(r.plannedMinutes)}</td>
              <td className="num">{fmtDuration(r.actualMinutes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {note && <p className="muted small note">{note}</p>}
    </>
  );
}

function MoneyTable({ title, rows }: { title: string; rows: { label: string; cents: number; count: number }[] }) {
  const top = Math.max(...rows.map((r) => r.cents));
  return (
    <>
      <h3>{title}</h3>
      <table className="report-table">
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <td>
                {labelText(r.label)}
                <span className="bars" aria-hidden="true">
                  <span className="bar-actual" style={{ width: `${share(r.cents, top)}%` }} />
                </span>
              </td>
              <td className="num count">{r.count}</td>
              <td className="num">{fmtMoney(r.cents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
