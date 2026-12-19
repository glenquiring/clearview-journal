// Path: src/views/WeekView.tsx   Change type: NEW
// Seven days as compact lists, with planned and actual hours added up from the ledger.

import { ChevronLeft, ChevronRight, Flag } from "lucide-react";
import { SheetTarget } from "../components/EntrySheet";
import { addDays, fmtClock, fmtDuration, fmtShortDate, fmtWeekday, localDateStr, weekStart } from "../lib/dates";
import { useDisplay } from "../lib/display";
import { buildAgenda, dueOn, minutesOnDay, runningBlock } from "../lib/ledger";
import { useNow } from "../lib/now";
import { useLedger } from "../lib/store";

interface Props {
  day: string;
  setDay: (day: string) => void;
  onPickDay: (day: string) => void;
  onOpen: (target: SheetTarget) => void;
}

export default function WeekView({ day, setDay, onPickDay, onOpen }: Props) {
  const { visible, blocks } = useLedger();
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

      <div className="week-grid">
        {days.map((d) => {
          const agenda = buildAgenda(visible, blocks, d, now);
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
    </div>
  );
}
