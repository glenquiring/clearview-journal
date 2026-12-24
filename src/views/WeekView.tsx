// Path: src/views/WeekView.tsx   Change type: REPLACEMENT
// Seven days as compact lists, with planned and actual hours added up from the ledger,
// a way to jump to any date, and a list of every appointment still ahead.

import { useState } from "react";
import { ChevronLeft, ChevronRight, Flag } from "lucide-react";
import AreaFilter from "../components/AreaFilter";
import { SheetTarget } from "../components/EntrySheet";
import { addDays, fmtClock, fmtDuration, fmtMonthYear, fmtShortDate, fmtWeekday, localDateStr, weekStart } from "../lib/dates";
import { useDisplay } from "../lib/display";
import { allDayOn, buildAgenda, dueOn, minutesOnDay, runningBlock, byMonth, howFarOff, upcomingItems } from "../lib/ledger";
import { holidayLabel, holidaysAhead, holidaysOn } from "../lib/holidays";
import { useNow } from "../lib/now";
import { useLedger } from "../lib/store";

interface Props {
  day: string;
  setDay: (day: string) => void;
  onPickDay: (day: string) => void;
  onOpen: (target: SheetTarget) => void;
  /** Which list to open on; seven days unless a tip points at Upcoming. */
  startOn?: Mode;
}

type Mode = "week" | "upcoming";

export default function WeekView({ day, setDay, onPickDay, onOpen, startOn = "week" }: Props) {
  const { visible, blocks } = useLedger();
  const [mode, setMode] = useState<Mode>(startOn);
  const { areaColor } = useDisplay();
  const now = useNow(Boolean(runningBlock(blocks)));
  const today = localDateStr(now);
  const start = weekStart(day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const visibleIds = new Set(visible.map((c) => c.id));
  const shownBlocks = blocks.filter((b) => visibleIds.has(b.commitment_id));
  const planned = days.reduce((sum, d) => sum + minutesOnDay(shownBlocks, d, "planned", now), 0);
  const actual = days.reduce((sum, d) => sum + minutesOnDay(shownBlocks, d, "actual", now), 0);
  const isThisWeek = start === weekStart(today);
  const upcoming = upcomingItems(visible, blocks, today);
  // Holidays sit in the same list, first on their day. The number on the button counts only your own entries.
  const ahead = [
    ...holidaysAhead(today).map((h) => ({ day: h.day, holiday: h, item: null })),
    ...upcoming.map((item) => ({ day: item.day, holiday: null, item })),
  ].sort((a, b) => a.day.localeCompare(b.day));
  const months = byMonth(ahead);

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">
            Planned {fmtDuration(planned)} · actual {fmtDuration(actual)}
          </div>
          <h1>
            {fmtShortDate(start)} to {fmtShortDate(days[6])}
          </h1>
        </div>
        <div className="day-nav">
          <button className="icon-btn" aria-label="Previous week" onClick={() => setDay(addDays(start, -7))}>
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          {!isThisWeek && (
            <button className="btn small" onClick={() => setDay(today)}>
              This week
            </button>
          )}
          <button className="icon-btn" aria-label="Next week" onClick={() => setDay(addDays(start, 7))}>
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        </div>
      </header>

      <AreaFilter />

      <div className="week-tools">
        <div className="segmented two block" role="group" aria-label="What to show">
          <button className={mode === "week" ? "seg on" : "seg"} aria-pressed={mode === "week"} onClick={() => setMode("week")}>
            Seven days
          </button>
          <button className={mode === "upcoming" ? "seg on" : "seg"} aria-pressed={mode === "upcoming"} onClick={() => setMode("upcoming")}>
            Upcoming ({upcoming.length})
          </button>
        </div>
        {mode === "week" && (
          <label className="field week-jump">
            <span>Go to a date</span>
            <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
          </label>
        )}
      </div>

      {mode === "upcoming" && (
        <section aria-labelledby="upcoming-h" className="upcoming">
          <h2 id="upcoming-h">Everything dated ahead</h2>
          {upcoming.length === 0 && (
            <div className="card pad muted">Nothing of your own dated ahead. Use + to add an appointment, or give a task a due date.</div>
          )}
          {months.map((group) => (
              <div key={group.key} className="month upcoming-month">
                <h3>{fmtMonthYear(Number(group.key.slice(0, 4)), Number(group.key.slice(5, 7)) - 1)}</h3>
                {group.rows.map(({ holiday, item: row }) => !row ? (
                  <div key={holiday.day + holiday.name} className="upcoming-row holiday-row">
                    <span className="week-item">
                      <span className="upcoming-when">
                        <strong>{fmtWeekday(holiday.day)}</strong>
                        <span>All day · {howFarOff(holiday.day, today)}</span>
                      </span>
                      <span className="bar" aria-hidden="true" />
                      <span className="week-title">{holidayLabel(holiday)}</span>
                      <span className="pill">Holiday</span>
                    </span>
                  </div>
                ) : (
                  <div key={`${row.what}-${row.commitment.id}-${row.startsAt ?? ""}`} className="upcoming-row">
                    <button className="week-item" onClick={() => onOpen({ mode: "edit", id: row.commitment.id })}>
                      <span className="upcoming-when">
                        <strong>{fmtWeekday(row.day)}</strong>
                        <span>
                          {row.startsAt ? `${fmtClock(row.startsAt)} · ` : row.what === "appointment" ? "All day · " : ""}
                          {howFarOff(row.day, today)}
                        </span>
                      </span>
                      <span className="bar" style={{ background: areaColor(row.commitment) }} aria-hidden="true" />
                      <span className="week-title">
                        {row.commitment.title}
                        {(row.commitment.person || row.commitment.location) && (
                          <span className="muted small app-meta">{[row.commitment.person, row.commitment.location].filter(Boolean).join(" · ")}</span>
                        )}
                      </span>
                      {row.what !== "appointment" && <span className="pill">{row.what === "milestone" ? "Milestone" : row.what === "booked" ? "Booked" : "Task due"}</span>}
                      {row.repeats && <span className="pill">Repeats</span>}
                    </button>
                    <button
                      className="btn small"
                      aria-label={`Show the week of ${fmtWeekday(row.day)}`}
                      onClick={() => {
                        setDay(row.day);
                        setMode("week");
                      }}
                    >
                      Week
                    </button>
                  </div>
                ))}
              </div>
            ))}
          <p className="muted small">Appointments, federal holidays, milestones, open tasks with a due date, and time booked for a task. Anything that repeats is listed once, at its next date. The number above counts your own entries, not holidays.</p>
        </section>
      )}

      {mode === "week" && (
      <div className="week-grid">
        {days.map((d) => {
          const allDay = allDayOn(visible, blocks, d);
          const agenda = buildAgenda(visible, blocks, d, now).filter((r) => !allDay.includes(r.commitment));
          const due = dueOn(visible, d).filter((c) => !agenda.some((r) => r.commitment.id === c.id));
          const dayPlanned = minutesOnDay(shownBlocks, d, "planned", now);
          const dayActual = minutesOnDay(shownBlocks, d, "actual", now);
          return (
            <section key={d} className={d === today ? "week-day is-today" : "week-day"} aria-label={fmtWeekday(d)}>
              <button className="week-head" onClick={() => onPickDay(d)}>
                <span className="row-title">{fmtWeekday(d)}</span>
                <span className="row-meta">
                  {dayPlanned + dayActual > 0 ? `${fmtDuration(dayPlanned)} planned · ${fmtDuration(dayActual)} actual` : ""}
                </span>
              </button>
              {holidaysOn(d).map((h) => (
                <div key={h.name} className="week-item holiday-row">
                  <span className="week-time">All day</span>
                  <span className="bar" aria-hidden="true" />
                  <span className="week-title">{holidayLabel(h)}</span>
                </div>
              ))}
              {allDay.map((c) => (
                <button key={c.id} className="week-item" onClick={() => onOpen({ mode: "edit", id: c.id })}>
                  <span className="week-time">All day</span>
                  <span className="bar" style={{ background: areaColor(c) }} aria-hidden="true" />
                  <span className="week-title">{c.title}</span>
                  {c.done && <span className="pill done">Done</span>}
                </button>
              ))}
              {due.map((c) => (
                <button key={c.id} className="week-item" onClick={() => onOpen({ mode: "edit", id: c.id })}>
                  <span className="week-time">
                    {c.kind === "milestone" ? <Flag size={14} aria-label="Milestone" /> : "due"}
                  </span>
                  <span className={c.done ? "week-title struck" : "week-title"}>{c.title}</span>
                </button>
              ))}
              {agenda.map((row) => (
                <button key={row.commitment.id} className="week-item" onClick={() => onOpen({ mode: "edit", id: row.commitment.id })}>
                  <span className="week-time">{fmtClock(row.anchor.starts_at)}</span>
                  <span className="bar" style={{ background: areaColor(row.commitment) }} aria-hidden="true" />
                  <span className="week-title">{row.commitment.title}</span>
                  {row.status !== "planned" && <span className="pill done">{row.status === "running" ? "Running" : "Done"}</span>}
                </button>
              ))}
            </section>
          );
        })}
      </div>
      )}
    </div>
  );
}
