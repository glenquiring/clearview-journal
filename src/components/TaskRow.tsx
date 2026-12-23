// Path: src/components/TaskRow.tsx   Change type: REPLACEMENT (star for today's list, progress, and a flag when a task stalls)
import { Check, Play, Star } from "lucide-react";
import { fmtShortDate } from "../lib/dates";
import { useDisplay } from "../lib/display";
import { daysOverdue, runningBlock } from "../lib/ledger";
import { isCarriedOver, movementOf, progressOf, progressText } from "../lib/progress";
import { useLedger } from "../lib/store";
import { Commitment, FLAG_LABELS, sourceLabel } from "../lib/types";
import { ProgressBar } from "./TaskProgress";

export default function TaskRow({ task, today, onOpen }: { task: Commitment; today: string; onOpen: (id: string) => void }) {
  const ledger = useLedger();
  const { meta } = useDisplay();
  const overdue = daysOverdue(task, today);
  const due = task.due_date && overdue === 0 ? `due ${fmtShortDate(task.due_date)}` : "";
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
          {(overdue > 0 || movement.stalled || isCarriedOver(task, today)) && (
            <span className="row-pills">
              {overdue > 0 && <span className="pill warn">{overdue} day{overdue === 1 ? "" : "s"} overdue</span>}
              {movement.stalled && <span className="pill warn">{movement.note}</span>}
              {isCarriedOver(task, today) && <span className="pill">Carried over</span>}
            </span>
          )}
          <span className="row-meta">{meta(task, [flag, due, task.delegated_to ? `to ${task.delegated_to}` : "", task.source ? `added by ${sourceLabel(task.source)}` : ""])}</span>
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
      {!task.done && (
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
