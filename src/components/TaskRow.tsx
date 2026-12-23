// Path: src/components/TaskRow.tsx   Change type: REPLACEMENT (star for today's list, progress, and a flag when a task stalls)
import { Check, Play, Star } from "lucide-react";
import { fmtClock, fmtShortDate, isoToLocalDate } from "../lib/dates";
import { useDisplay } from "../lib/display";
import { daysOverdue, nextPlanned, runningBlock } from "../lib/ledger";
import { isCarriedOver, listReason, movementOf, progressOf, progressText } from "../lib/progress";
import { useLedger } from "../lib/store";
import { Commitment, FLAG_LABELS, sourceLabel } from "../lib/types";
import { ProgressBar } from "./TaskProgress";

export default function TaskRow({ task, today, onOpen }: { task: Commitment; today: string; onOpen: (id: string) => void }) {
  const ledger = useLedger();
  const { meta } = useDisplay();
  const overdue = daysOverdue(task, today);
  const reason = task.done ? null : listReason(task, ledger.blocks, today);
  const dueToday = !task.done && task.due_date === today;
  const booking = task.done || reason === "missed" ? undefined : nextPlanned(ledger.blocks, task.id);
  const bookedDay = booking ? isoToLocalDate(booking.starts_at) : "";
  const booked = booking && bookedDay >= today ? `booked ${bookedDay === today ? "" : `${fmtShortDate(bookedDay)}, `}${fmtClock(booking.starts_at)}` : "";
  const carried = reason === "starred" && isCarriedOver(task, today);
  const due = task.due_date && overdue === 0 && !dueToday ? `due ${fmtShortDate(task.due_date)}` : "";
  const isRunning = runningBlock(ledger.blocks)?.commitment_id === task.id;
  const progress = progressOf(task, ledger.steps, ledger.counts);
  const movement = movementOf(task, ledger.steps, ledger.counts, ledger.blocks, today);
  const flag = task.priority_flag && !task.done ? FLAG_LABELS[task.priority_flag] : "";

  return (
    <li className="row">
      <button
        className="icon-btn"
        aria-label={task.done ? `Reopen: ${task.title}` : `Mark done: ${task.title}`}
        onClick={() => void ledger.setDone(task.id, !task.done)}
      >
        <span className={task.done ? "checkbox checked" : "checkbox"} aria-hidden="true">
          <Check size={14} />
        </span>
      </button>
      <button className="row-main" onClick={() => onOpen(task.id)}>
        <span className="row-text">
          <span className={task.done ? "row-title regular struck" : "row-title regular"}>{task.title}</span>
          {(overdue > 0 || dueToday || reason === "missed" || movement.stalled || carried) && (
            <span className="row-pills">
              {overdue > 0 && <span className="pill warn">{overdue} day{overdue === 1 ? "" : "s"} overdue</span>}
              {dueToday && <span className="pill accent">Due today</span>}
              {reason === "missed" && <span className="pill warn">Booked time passed</span>}
              {movement.stalled && <span className="pill warn">{movement.note}</span>}
              {carried && <span className="pill">Unfinished from before</span>}
            </span>
          )}
          <span className="row-meta">{meta(task, [flag, due, booked, task.delegated_to ? `to ${task.delegated_to}` : "", task.source ? `added by ${sourceLabel(task.source)}` : ""])}</span>
          {progress.by !== "none" && !task.done && (
            <span className="row-progress">
              <ProgressBar progress={progress} />
              <span>{progressText(progress)}</span>
            </span>
          )}
        </span>
      </button>
      {!isRunning && !task.done && (
        <button className="icon-btn slim" aria-label={`Start timer: ${task.title}`} onClick={() => void ledger.startTimer(task.id)}>
          <Play size={20} aria-hidden="true" />
        </button>
      )}
      {/* A due or booked task is on today's list by its date, so there is no star to take off. */}
      {!task.done && (reason === null || reason === "starred") && (
        <button
          className={task.starred_on ? "icon-btn slim star on" : "icon-btn slim star"}
          aria-pressed={Boolean(task.starred_on)}
          aria-label={`On today's list: ${task.title}`}
          onClick={() => void ledger.setStarred(task.id, !task.starred_on)}
        >
          <Star size={20} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
