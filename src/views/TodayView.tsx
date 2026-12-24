// Path: src/views/TodayView.tsx   Change type: REPLACEMENT (today's list in place of all open tasks)
// A view of the ledger for one day. It holds no ledger data of its own.

import { ChevronLeft, ChevronRight, Mic, Play, Plus, Settings as SettingsIcon, Square } from "lucide-react";
import { FormEvent, useState } from "react";
import AreaFilter from "../components/AreaFilter";
import { SheetTarget } from "../components/EntrySheet";
import QuickTips from "../components/QuickTips";
import TaskRow from "../components/TaskRow";
import { addDays, dayDiff, fmtClock, fmtDuration, fmtElapsed, fmtLongDate, fmtShortDate, localDateStr } from "../lib/dates";
import { useDisplay } from "../lib/display";
import { allDayOn, blockMinutes, buildAgenda, openTasks, runningBlock, upcomingMilestones, withoutFutureRepeats } from "../lib/ledger";
import { useNow } from "../lib/now";
import { suggestions, todaysList } from "../lib/progress";
import { HelpKey } from "../lib/help";
import { holidayLabel, holidaysOn } from "../lib/holidays";
import { useLedger } from "../lib/store";
import { Tip } from "../lib/tips";

interface Props {
  day: string;
  setDay: (day: string) => void;
  onOpen: (target: SheetTarget) => void;
  onSettings: () => void;
  onSpeak: () => void;
  onAllTasks: () => void;
  onLearn: (ask: { topic: HelpKey; word?: string }) => void;
  onVisit: (place: NonNullable<Tip["open"]>) => void;
}

/** How many open tasks are offered under today's list. The rest are on the Tasks screen. */
const OFFERED = 5;

export default function TodayView({ day, setDay, onOpen, onSettings, onSpeak, onAllTasks, onLearn, onVisit }: Props) {
  const ledger = useLedger();
  const { blocks, visible } = ledger;
  const { meta, areaColor } = useDisplay();
  const running = runningBlock(blocks);
  const now = useNow(Boolean(running));
  const today = localDateStr(now);
  const [quick, setQuick] = useState("");
  const [busy, setBusy] = useState(false);

  const allDay = allDayOn(visible, blocks, day);
  const holidays = holidaysOn(day);
  // An all-day appointment keeps its place at the top, even once time is recorded on it.
  const agenda = buildAgenda(visible, blocks, day, now).filter((row) => !allDay.includes(row.commitment));
  const tasks = openTasks(withoutFutureRepeats(visible, today));
  // The list belongs to today. Other days keep the plain list of open tasks.
  const isToday = day === today;
  const list = todaysList(visible, blocks, today);
  const listDone = list.filter((t) => t.done).length;
  const offered = suggestions(tasks, blocks, today);
  const milestone = upcomingMilestones(visible, day)[0];
  const runningCommitment = running ? ledger.commitments.find((c) => c.id === running.commitment_id) : undefined;
  const offset = dayDiff(today, day);
  const heading = offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : offset === -1 ? "Yesterday" : fmtShortDate(day);

  const addQuick = async (e: FormEvent) => {
    e.preventDefault();
    const title = quick.trim();
    if (!title || busy) return;
    setBusy(true);
    const ok = await ledger.addCommitment({ kind: "task", title, area_id: ledger.defaultAreaId, starred_on: isToday ? today : null });
    if (ok) setQuick("");
    setBusy(false);
  };

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">{fmtLongDate(day)}</div>
          <h1>{heading}</h1>
          {isToday && <p className="ask">What will I get done today?</p>}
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
          <button className="icon-btn" aria-label="Settings" onClick={onSettings}>
            <SettingsIcon size={22} aria-hidden="true" />
          </button>
        </div>
      </header>

      <AreaFilter />

      <form className="quick" onSubmit={addQuick}>
        <label className="sr-only" htmlFor="quick-add">
          {isToday ? "Add to today's list" : "Add a task"}
        </label>
        <input
          id="quick-add"
          type="text"
          placeholder={isToday ? "Add to today…" : "Add a task…"}
          value={quick}
          maxLength={200}
          onChange={(e) => setQuick(e.target.value)}
        />
        <button type="button" className="icon-btn boxed" aria-label="Speak it in" onClick={onSpeak}>
          <Mic size={22} aria-hidden="true" />
        </button>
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

      {isToday && <QuickTips onLearn={onLearn} onVisit={onVisit} />}

      <div className="columns">
        <section aria-labelledby="agenda-h">
          <h2 id="agenda-h">Schedule</h2>
          {agenda.length + allDay.length + holidays.length === 0 ? (
            <p className="empty">Nothing scheduled. Use + to add an appointment, or open a task and book time for it.</p>
          ) : (
            <ul className="list">
              {holidays.map((h) => (
                <li key={h.name} className="row holiday-row">
                  <span className="row-main">
                    <span className="row-time">All day</span>
                    <span className="bar" aria-hidden="true" />
                    <span className="row-text">
                      <span className="row-title">{holidayLabel(h)}</span>
                      <span className="row-meta">Federal holiday</span>
                    </span>
                  </span>
                </li>
              ))}
              {allDay.map((c) => (
                <li key={c.id} className="row">
                  <button className="row-main" onClick={() => onOpen({ mode: "edit", id: c.id })}>
                    <span className="row-time">All day</span>
                    <span className="bar" style={{ background: areaColor(c) }} aria-hidden="true" />
                    <span className="row-text">
                      <span className="row-title">{c.title}</span>
                      <span className="row-meta">{meta(c)}</span>
                    </span>
                  </button>
                  {c.done && <span className="pill done">Done</span>}
                </li>
              ))}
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
                      <span className="bar" style={{ background: areaColor(c) }} aria-hidden="true" />
                      <span className="row-text">
                        <span className="row-title">{c.title}</span>
                        <span className="row-meta">{meta(c, c.kind === "task" ? ["Task", ...extra] : extra)}</span>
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
          <h2 id="tasks-h">
            {isToday ? "Today's list" : "Tasks"}
            {isToday && list.length > 0 && <span className="count">{listDone} of {list.length} done</span>}
          </h2>
          {isToday ? (
            <>
              {list.length === 0 ? (
                <p className="empty">Nothing picked for today yet. {offered.length > 0 ? "Tap the star on a task below, or add one above." : "Add one above."}</p>
              ) : (
                <ul className="list">
                  {list.map((t) => (
                    <TaskRow key={t.id} task={t} today={today} onOpen={(id) => onOpen({ mode: "edit", id })} />
                  ))}
                </ul>
              )}
              {offered.length > 0 && (
                <div className="suggest">
                  <h2 id="suggest-h">Could go on today's list</h2>
                  <ul className="list">
                    {offered.slice(0, OFFERED).map((t) => (
                      <TaskRow key={t.id} task={t} today={today} onOpen={(id) => onOpen({ mode: "edit", id })} />
                    ))}
                  </ul>
                  {offered.length > OFFERED && (
                    <button className="btn small gap-top" onClick={onAllTasks}>
                      All tasks ({offered.length - OFFERED} more)
                    </button>
                  )}
                </div>
              )}
            </>
          ) : tasks.length === 0 ? (
            <p className="empty">No open tasks.</p>
          ) : (
            <ul className="list">
              {tasks.map((t) => (
                <TaskRow key={t.id} task={t} today={today} onOpen={(id) => onOpen({ mode: "edit", id })} />
              ))}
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

function countdown(days: number): string {
  if (days === 0) return "today";
  return days === 1 ? "in 1 day" : `in ${days} days`;
}
