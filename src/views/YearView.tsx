// Path: src/views/YearView.tsx   Change type: NEW
// Twelve months of milestones, hard deadlines and appointments, by fiscal year (July to June) or calendar year.

import { Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import AreaFilter from "../components/AreaFilter";
import { SheetTarget } from "../components/EntrySheet";
import { fmtClock, fmtMonthYear, localDateStr, monthKey, parseLocalDate } from "../lib/dates";
import { holidayLabel, holidaysIn } from "../lib/holidays";
import { planMonths, planYearOf, upcomingAppointments, YearMode } from "../lib/ledger";
import { useLedger } from "../lib/store";

const MODE_KEY = "cj_year_mode";

function storedMode(): YearMode {
  try {
    return localStorage.getItem(MODE_KEY) === "calendar" ? "calendar" : "fiscal";
  } catch {
    return "fiscal";
  }
}

export default function YearView({ onOpen }: { onOpen: (target: SheetTarget) => void }) {
  const { visible, blocks } = useLedger();
  const today = localDateStr();
  const [mode, setModeState] = useState<YearMode>(storedMode);
  const [year, setYear] = useState(() => planYearOf(today, storedMode()));

  const setMode = (next: YearMode) => {
    setModeState(next);
    setYear(planYearOf(today, next));
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      /* the choice still applies for this visit */
    }
  };

  // The year plan shows what is pinned to a date: milestones, and tasks flagged as hard deadlines.
  const dated = visible.filter(
    (c) => c.due_date && (c.kind === "milestone" || (c.kind === "task" && c.priority_flag === "hard_deadline")),
  );
  // Appointments sit in their month too. One that repeats shows once, at its next date.
  const appointments = [
    ...upcomingAppointments(visible.filter((c) => !c.repeat_id), blocks, "0000-01-01"),
    ...upcomingAppointments(visible, blocks, today).filter((row) => row.repeats),
  ].sort((a, b) => a.day.localeCompare(b.day) || (a.block?.starts_at ?? "").localeCompare(b.block?.starts_at ?? ""));
  const months = planMonths(year, mode);
  const title = mode === "fiscal" ? `FY ${year}–${String(year + 1).slice(2)}` : String(year);

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">{mode === "fiscal" ? "July to June" : "January to December"}</div>
          <h1>{title}</h1>
        </div>
        <div className="day-nav">
          <button className="icon-btn" aria-label="Previous year" onClick={() => setYear(year - 1)}>
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          <button className="icon-btn" aria-label="Next year" onClick={() => setYear(year + 1)}>
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        </div>
      </header>

      <AreaFilter />

      <div className="year-tools">
        <div className="segmented two" role="group" aria-label="Year type">
          <button className={mode === "fiscal" ? "seg on" : "seg"} aria-pressed={mode === "fiscal"} onClick={() => setMode("fiscal")}>
            Fiscal year
          </button>
          <button className={mode === "calendar" ? "seg on" : "seg"} aria-pressed={mode === "calendar"} onClick={() => setMode("calendar")}>
            Calendar year
          </button>
        </div>
        <button className="btn primary" onClick={() => onOpen({ mode: "new", kind: "milestone" })}>
          <Plus size={18} aria-hidden="true" /> Milestone
        </button>
      </div>

      <div className="year-grid">
        {months.map(({ year: y, month }) => {
          const key = monthKey(y, month);
          const items = dated
            .filter((c) => (c.due_date as string).startsWith(key))
            .sort((a, b) => (a.due_date as string).localeCompare(b.due_date as string));
          const appts = appointments.filter((row) => row.day.startsWith(key));
          const holidays = holidaysIn(y).filter((h) => h.day.startsWith(key));
          // Holidays take their place among the appointments, by date.
          const booked = [
            ...holidays.map((h) => ({ day: h.day, holiday: h, row: null })),
            ...appts.map((row) => ({ day: row.day, holiday: null, row })),
          ].sort((a, b) => a.day.localeCompare(b.day));
          const isCurrent = today.startsWith(key);
          return (
            <section key={key} className={isCurrent ? "month is-today" : "month"} aria-label={fmtMonthYear(y, month)}>
              <h2>{fmtMonthYear(y, month)}</h2>
              {items.length === 0 && booked.length === 0 && <p className="week-empty">Nothing dated</p>}
              {items.map((c) => (
                <button key={c.id} className="week-item" onClick={() => onOpen({ mode: "edit", id: c.id })}>
                  <span className="week-time">{parseLocalDate(c.due_date as string).getDate()}</span>
                  <span className={c.done ? "week-title struck" : "week-title"}>{c.title}</span>
                  {c.done ? <Check size={16} aria-label="Done" /> : c.kind === "task" && <span className="pill">Deadline</span>}
                </button>
              ))}
              {booked.map(({ holiday, row }) => !row ? (
                <div key={holiday.day + holiday.name} className="week-item holiday-row">
                  <span className="week-time">{parseLocalDate(holiday.day).getDate()}</span>
                  <span className="week-title">{holidayLabel(holiday)}</span>
                  <span className="pill">Holiday</span>
                </div>
              ) : (
                <button key={row.block?.id ?? row.commitment.id} className="week-item" onClick={() => onOpen({ mode: "edit", id: row.commitment.id })}>
                  <span className="week-time">{parseLocalDate(row.day).getDate()}</span>
                  <span className={row.day < today ? "week-title muted" : "week-title"}>
                    {row.commitment.title}
                    <span className="muted small app-meta">{row.block ? fmtClock(row.block.starts_at) : "All day"}</span>
                  </span>
                  <span className="pill">{row.repeats ? "Repeats" : "Appointment"}</span>
                </button>
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
