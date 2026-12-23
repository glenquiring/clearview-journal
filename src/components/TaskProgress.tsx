// Path: src/components/TaskProgress.tsx   Change type: NEW
// The top of an open task: how far along it is, whether it is moving, and its
// steps or its count. Everything here saves at once; it does not wait for
// "Save changes".

import { ArrowUp, Check, Star, Trash2 } from "lucide-react";
import { KeyboardEvent, useState } from "react";
import { fmtShortDate, localDateStr } from "../lib/dates";
import { countsOf, listReason, Movement, movementOf, Progress, progressOf, progressText, stepsOf } from "../lib/progress";
import { useLedger } from "../lib/store";
import WordHelp from "./WordHelp";
import { Commitment, TaskStep } from "../lib/types";

/** The bar alone. The words beside it carry the meaning, so it is hidden from screen readers. */
export function ProgressBar({ progress }: { progress: Progress }) {
  const share = progress.total === 0 ? 0 : Math.min(1, progress.done / progress.total);
  return (
    <span className="progress-bar" aria-hidden="true">
      <span style={{ width: `${share * 100}%` }} />
    </span>
  );
}

function MovementStrip({ movement }: { movement: Movement }) {
  const forward = movement.days.filter((d) => d.mark === "forward").length;
  const time = movement.days.filter((d) => d.mark === "time").length;
  const words = { forward: "moved forward", time: "worked on, nothing finished", none: "nothing" };
  return (
    <div className="move">
      <span className="small muted-inline">Last 14 days</span>
      <div className="move-strip" role="img" aria-label={`Last 14 days: moved forward on ${forward}, worked on with nothing finished on ${time}.`}>
        {movement.days.map((d) => (
          <span key={d.day} className={`move-day ${d.mark}`} title={`${fmtShortDate(d.day)}: ${words[d.mark]}`} />
        ))}
      </div>
      <div className="key-items small" aria-hidden="true">
        <span className="key-item"><span className="move-day forward" /> Moved forward</span>
        <span className="key-item"><span className="move-day time" /> Worked on, nothing finished</span>
      </div>
      <WordHelp words={["Moved forward", "Worked on, nothing finished"]} />
    </div>
  );
}

/** Why a task is on today's list without a star, and how to take it off. */
const REASONS = {
  due: "On today's list because its due date is here. Move the date to take it off.",
  booked: "On today's list because you booked time for it today.",
  missed: "On today's list because its booked time passed. Book another time, or remove the old booking, to take it off.",
};

/** Enter in one of these boxes adds the item; it must not save and close the whole panel. */
const onEnter = (act: () => void) => (e: KeyboardEvent) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  act();
};

export default function TaskProgress({ task }: { task: Commitment }) {
  const ledger = useLedger();
  const [newStep, setNewStep] = useState("");
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState("");
  const [target, setTarget] = useState("");
  const [confirmStop, setConfirmStop] = useState(false);
  const [busy, setBusy] = useState(false);

  const steps = stepsOf(ledger.steps, task.id);
  const progress = progressOf(task, ledger.steps, ledger.counts);
  const movement = movementOf(task, ledger.steps, ledger.counts, ledger.blocks, localDateStr());
  const reason = listReason(task, ledger.blocks, localDateStr());
  const next = steps.find((s) => !s.done_at);
  const counted = countsOf(ledger.counts, task.id);

  /** One write at a time, so a double tap cannot add twice. */
  const once = async (work: () => Promise<boolean>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    const ok = await work();
    setBusy(false);
    return ok;
  };
  const whole = (text: string) => (/^\d{1,6}$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= 100_000 ? Number(text) : null);

  const addStep = async () => {
    if (newStep.trim() && (await once(() => ledger.addStep(task.id, newStep)))) setNewStep("");
  };
  const addAmount = async () => {
    const n = whole(amount);
    if (n && (await once(() => ledger.addCount(task.id, n)))) setAmount("");
  };
  const startCounting = async () => {
    const n = whole(target);
    if (n && (await once(() => ledger.setCountTarget(task.id, n)))) setTarget("");
  };

  return (
    <section className="time-box progress-box" aria-label="Progress">
      <div className="progress-head">
        <strong>{progressText(progress) || "No steps yet"}</strong>
        <span className={movement.stalled ? "pill warn" : "small"} role="status">{movement.note}</span>
      </div>
      {progress.by !== "none" && <ProgressBar progress={progress} />}
      <MovementStrip movement={movement} />

      {!task.done && movement.stalled && <p className="ask">What is holding it up?</p>}
      {!task.done && reason !== null && reason !== "starred" && (
        <p className="small muted-inline note">{REASONS[reason]}</p>
      )}
      {!task.done && (reason === null || reason === "starred") && (
        <button type="button" className={task.starred_on ? "btn small star-btn on" : "btn small star-btn"} aria-pressed={Boolean(task.starred_on)} disabled={busy} onClick={() => void once(() => ledger.setStarred(task.id, !task.starred_on))}>
          <Star size={18} aria-hidden="true" /> {task.starred_on ? "On today's list" : "Put on today's list"}
        </button>
      )}

      {progress.by === "count" ? (
        <>
          <div className="sheet-actions">
            <button type="button" className="btn accent-btn grow" disabled={busy} onClick={() => void once(() => ledger.addCount(task.id, 1))}>
              One more done
            </button>
            <button type="button" className="btn" disabled={busy || counted.length === 0} onClick={() => void once(() => ledger.undoCount(task.id))}>
              Undo last
            </button>
          </div>
          <div className="quick">
            <input type="text" inputMode="numeric" aria-label="Add several at once" placeholder="Add several, such as 5" value={amount} onChange={(e) => setAmount(e.target.value)} onKeyDown={onEnter(() => void addAmount())} />
            <button type="button" className="btn" disabled={busy || !whole(amount)} onClick={() => void addAmount()}>Add</button>
          </div>
          <div className="quick">
            <input type="text" inputMode="numeric" aria-label="Change the number to reach" placeholder={`Number to reach: ${task.count_target}`} value={target} onChange={(e) => setTarget(e.target.value)} onKeyDown={onEnter(() => void startCounting())} />
            <button type="button" className="btn" disabled={busy || !whole(target)} onClick={() => void startCounting()}>Change</button>
          </div>
          <button type="button" className={confirmStop ? "btn small danger" : "btn small"} disabled={busy} onClick={() => (confirmStop ? void once(() => ledger.setCountTarget(task.id, null)).then(() => setConfirmStop(false)) : setConfirmStop(true))}>
            {confirmStop ? `Confirm: remove the count of ${progress.done}` : "Stop counting"}
          </button>
        </>
      ) : (
        <>
          {steps.length > 0 && (
            <>
              <div className="steps-head">
                <span>Steps</span>
                <button type="button" className="btn small" aria-pressed={editing} onClick={() => setEditing(!editing)}>
                  {editing ? "Finish editing" : "Edit steps"}
                </button>
              </div>
              <ul className="steps">
                {steps.map((s, i) =>
                  editing ? (
                    <StepEditor key={s.id} step={s} first={i === 0} busy={busy} once={once} />
                  ) : (
                    <li key={s.id}>
                      <button type="button" role="checkbox" aria-checked={Boolean(s.done_at)} className={s === next ? "step next" : "step"} disabled={busy} onClick={() => void once(() => ledger.setStepDone(s.id, !s.done_at))}>
                        <span className={s.done_at ? "checkbox checked" : "checkbox"} aria-hidden="true">
                          <Check size={14} />
                        </span>
                        <span className={s.done_at ? "step-title struck" : "step-title"}>{s.title}</span>
                        {s === next && <span className="pill accent">Next</span>}
                      </button>
                    </li>
                  ),
                )}
              </ul>
            </>
          )}
          <div className="quick">
            <input type="text" aria-label="Add a step" placeholder="Add a step…" maxLength={200} value={newStep} onChange={(e) => setNewStep(e.target.value)} onKeyDown={onEnter(() => void addStep())} />
            <button type="button" className="btn" disabled={busy || !newStep.trim()} onClick={() => void addStep()}>Add</button>
          </div>
          {steps.length === 0 && (
            <div className="quick">
              <input type="text" inputMode="numeric" aria-label="Or count toward a number" placeholder="Or a number to reach, such as 25" value={target} onChange={(e) => setTarget(e.target.value)} onKeyDown={onEnter(() => void startCounting())} />
              <button type="button" className="btn" disabled={busy || !whole(target)} onClick={() => void startCounting()}>Count</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function StepEditor({ step, first, busy, once }: { step: TaskStep; first: boolean; busy: boolean; once: (work: () => Promise<boolean>) => Promise<boolean> }) {
  const ledger = useLedger();
  const [title, setTitle] = useState(step.title);
  // Saves when the box loses focus, on its own path: `once` would drop the tap that took the focus away.
  const save = () => {
    if (!title.trim()) setTitle(step.title);
    else if (title.trim() !== step.title) void ledger.renameStep(step.id, title);
  };
  return (
    <li className="step-edit">
      <input type="text" aria-label={`Step: ${step.title}`} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={save} onKeyDown={onEnter(save)} />
      <button type="button" className="icon-btn" aria-label={`Move up: ${step.title}`} disabled={first || busy} onClick={() => void once(() => ledger.moveStepUp(step.id))}>
        <ArrowUp size={18} aria-hidden="true" />
      </button>
      <button type="button" className="icon-btn" aria-label={`Delete step: ${step.title}`} disabled={busy} onClick={() => void once(() => ledger.deleteStep(step.id))}>
        <Trash2 size={18} aria-hidden="true" />
      </button>
    </li>
  );
}
