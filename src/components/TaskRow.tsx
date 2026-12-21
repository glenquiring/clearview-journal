// Path: src/components/TaskRow.tsx   Change type: REPLACEMENT (shows who added a task when it was not typed in the app)
import { Check, Play } from "lucide-react";
import { fmtShortDate } from "../lib/dates";
import { useDisplay } from "../lib/display";
import { daysOverdue, runningBlock } from "../lib/ledger";
import { useLedger } from "../lib/store";
import { Commitment, FLAG_LABELS, sourceLabel } from "../lib/types";

export default function TaskRow({ task, today, onOpen }: { task: Commitment; today: string; onOpen: (id: string) => void }) {
  const ledger = useLedger();
  const { meta } = useDisplay();
  const overdue = daysOverdue(task, today);
  const due = task.due_date
    ? overdue > 0
      ? `${overdue} day${overdue === 1 ? "" : "s"} overdue`
      : `due ${fmtShortDate(task.due_date)}`
    : "";
  const isRunning = runningBlock(ledger.blocks)?.commitment_id === task.id;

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
          <span className="row-meta">{meta(task, [due, task.delegated_to ? `to ${task.delegated_to}` : "", task.source ? `added by ${sourceLabel(task.source)}` : ""])}</span>
        </span>
      </button>
      {overdue > 0 ? (
        <span className="pill warn">Overdue</span>
      ) : (
        task.priority_flag && !task.done && <span className="pill">{FLAG_LABELS[task.priority_flag]}</span>
      )}
      {!isRunning && !task.done && (
        <button className="icon-btn" aria-label={`Start timer: ${task.title}`} onClick={() => void ledger.startTimer(task.id)}>
          <Play size={20} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
