// Path: src/views/TodayView.tsx   Change type: NEW
// A view of the ledger for one day. It holds no ledger data of its own.

import { Check, ChevronLeft, ChevronRight, Play, Plus, Square } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { SheetTarget } from "../components/EntrySheet";
import { addDays, dayDiff, fmtClock, fmtDuration, fmtElapsed, fmtLongDate, fmtShortDate, localDateStr } from "../lib/dates";
import { blockMinutes, buildAgenda, daysOverdue, openTasks, runningBlock, upcomingMilestones } from "../lib/ledger";
import { useLedger } from "../lib/store";
import { areaVar } from "../lib/themes";
import { Area, Commitment, FLAG_LABELS } from "../lib/types";

/** Current time, refreshed every second while a timer runs, otherwise twice a minute. */
function useNow(fast: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), fast ? 1000 : 30_000);
    return () => window.clearInterval(id);
  }, [fast]);
  return now;
}

export default function TodayView({ onOpen }: { onOpen: (target: SheetTarget) => void }) {
  const ledger = useLedger();
  const { areas, blocks, settings } = ledger;
  const running = runningBlock(blocks);
  const now = useNow(Boolean(running));
  const today = localDateStr(now);
  const [day, setDay] = useState(today);
  const [quick, setQuick] = useState("");
  const [busy, setBusy] = useState(false);

  const areaById = useMemo(() => new Map(areas.map((a) => [a.id, a])), [areas]);
  const visible = useMemo(
    () => ledger.commitments.filter((c) => !c.area_id || !settings.hidden_area_ids.includes(c.area_id)),
    [ledger.commitments, settings.hidden_area_ids],
  );

  const agenda = buildAgenda(visible, blocks, day, now);
  const tasks = openTasks(visible);
  const milestone = upcomingMilestones(visible, day)[0];
  const runningCommitment = running ? ledger.commitments.find((c) => c.id === running.commitment_id) : undefined;
  const offset = dayDiff(today, day);
  const heading = offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : offset === -1 ? "Yesterday" : fmtShortDate(day);

  const addQuick = async (e: FormEvent) => {
    e.preventDefault();
    const title = quick.trim();
    if (!title || busy) return;
    setBusy(true);
    const ok = await ledger.addCommitment({ kind: "task", title, area_id: areas[0]?.id ?? null });
    if (ok) setQuick("");
    setBusy(false);
  };

  const meta = (c: Commitment, extra: string[] = []) =>
    [areaName(areaById, c), c.person, c.location, ...extra].filter(Boolean).join(" · ");

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">{fmtLongDate(day)}</div>
          <h1>{heading}</h1>
        </div>
        <div className="day-nav">
          <button className="icon-btn" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}>
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          {offset !== 0 && (
            <button className="btn small" onClick={() => setDay(today)}>
              Today
            </button>
          )}
          <button className="icon-btn" aria-label="Next day" onClick={() => setDay(addDays(day, 1))}>
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="chips" role="group" aria-label="Areas shown">
        {areas.map((a) => {
          const shown = !settings.hidden_area_ids.includes(a.id);
          return (
            <button
              key={a.id}
              className={shown ? "chip on" : "chip"}
              aria-pressed={shown}
              onClick={() => void ledger.toggleAreaHidden(a.id)}
            >
              <span className="dot" style={{ background: areaVar(a.color) }} aria-hidden="true" />
              {a.name}
            </button>
          );
        })}
      </div>

      <form className="quick" onSubmit={addQuick}>
        <label className="sr-only" htmlFor="quick-add">
          Add a task
        </label>
        <input
          id="quick-add"
          type="text"
          placeholder="Add a task…"
          value={quick}
          maxLength={200}
          onChange={(e) => setQuick(e.target.value)}
        />
        <button
          type="button"
          className="icon-btn boxed"
          aria-label="New entry with details"
          onClick={() => {
            onOpen({ mode: "new", title: quick.trim(), day });
            setQuick("");
          }}
        >
          <Plus size={22} aria-hidden="true" />
        </button>
        <button className="btn primary" type="submit" disabled={busy || !quick.trim()}>
          Add
        </button>
      </form>

      {running && runningCommitment && (
        <section className="timer" aria-label="Running timer">
          <button className="timer-main" onClick={() => onOpen({ mode: "edit", id: runningCommitment.id })}>
            <span className="eyebrow">In progress since {fmtClock(running.starts_at)}</span>
            <span className="row-title">{runningCommitment.title}</span>
            <span className="row-meta">{meta(runningCommitment)}</span>
          </button>
          <span className="timer-clock" aria-live="off">
            {fmtElapsed(blockMinutes(running, now) * 60)}
          </span>
          <button className="btn accent" onClick={() => void ledger.stopTimer()}>
            <Square size={16} aria-hidden="true" /> Stop
          </button>
        </section>
      )}

      <div className="columns">
        <section aria-labelledby="agenda-h">
          <h2 id="agenda-h">Schedule</h2>
          {agenda.length === 0 ? (
            <p className="empty">Nothing scheduled. Use + to add an appointment or log time.</p>
          ) : (
            <ul className="list">
              {agenda.map((row) => {
                const c = row.commitment;
                const extra =
                  row.actualMinutes > 0
                    ? [`actual ${fmtDuration(row.actualMinutes)}`]
                    : row.plannedMinutes > 0
                      ? [`planned ${fmtDuration(row.plannedMinutes)}`]
                      : [];
                return (
                  <li key={c.id} className="row">
                    <button className="row-main" onClick={() => onOpen({ mode: "edit", id: c.id })}>
                      <span className="row-time">
                        {fmtClock(row.anchor.starts_at)}
                        <span>{row.anchor.ends_at ? fmtClock(row.anchor.ends_at) : "now"}</span>
                      </span>
                      <span className="bar" style={{ background: areaColor(areaById, c) }} aria-hidden="true" />
                      <span className="row-text">
                        <span className="row-title">{c.title}</span>
                        <span className="row-meta">{meta(c, extra)}</span>
                      </span>
                    </button>
                    {row.status === "planned" ? (
                      <button className="icon-btn" aria-label={`Start timer: ${c.title}`} onClick={() => void ledger.startTimer(c.id)}>
                        <Play size={20} aria-hidden="true" />
                      </button>
                    ) : (
                      <span className={row.status === "running" ? "pill accent" : "pill done"}>
                        {row.status === "running" ? "Running" : "Done"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="tasks-h">
          <h2 id="tasks-h">Tasks</h2>
          {tasks.length === 0 ? (
            <p className="empty">No open tasks.</p>
          ) : (
            <ul className="list">
              {tasks.map((t) => {
                const overdue = daysOverdue(t, today);
                const due = t.due_date
                  ? overdue > 0
                    ? `${overdue} day${overdue === 1 ? "" : "s"} overdue`
                    : `due ${fmtShortDate(t.due_date)}`
                  : "";
                const isRunning = running?.commitment_id === t.id;
                return (
                  <li key={t.id} className="row">
                    <button className="icon-btn" aria-label={`Mark done: ${t.title}`} onClick={() => void ledger.setDone(t.id, true)}>
                      <span className="checkbox" aria-hidden="true">
                        <Check size={14} />
                      </span>
                    </button>
                    <button className="row-main" onClick={() => onOpen({ mode: "edit", id: t.id })}>
                      <span className="row-text">
                        <span className="row-title regular">{t.title}</span>
                        <span className="row-meta">{meta(t, [due, t.delegated_to ? `to ${t.delegated_to}` : ""])}</span>
                      </span>
                    </button>
                    {overdue > 0 ? (
                      <span className="pill warn">Overdue</span>
                    ) : (
                      t.priority_flag && <span className="pill">{FLAG_LABELS[t.priority_flag]}</span>
                    )}
                    {!isRunning && (
                      <button className="icon-btn" aria-label={`Start timer: ${t.title}`} onClick={() => void ledger.startTimer(t.id)}>
                        <Play size={20} aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {milestone && milestone.due_date && (
            <button className="milestone" onClick={() => onOpen({ mode: "edit", id: milestone.id })}>
              <span>
                <span className="eyebrow sub">Milestone · {fmtShortDate(milestone.due_date)}</span>
                <span className="row-title">{milestone.title}</span>
              </span>
              <span className="milestone-when">{countdown(dayDiff(day, milestone.due_date))}</span>
            </button>
          )}
        </section>
      </div>
    </div>
  );
}

function areaName(areaById: Map<string, Area>, c: Commitment): string {
  return (c.area_id && areaById.get(c.area_id)?.name) || "";
}

function areaColor(areaById: Map<string, Area>, c: Commitment): string {
  const area = c.area_id ? areaById.get(c.area_id) : undefined;
  return area ? areaVar(area.color) : "var(--line)";
}

function countdown(days: number): string {
  if (days === 0) return "today";
  return days === 1 ? "in 1 day" : `in ${days} days`;
}
