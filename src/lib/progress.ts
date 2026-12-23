// Path: src/lib/progress.ts   Change type: NEW
// Today's list, and how a task in progress is moving. Two separate questions:
// how far along is it, and is it moving. Everything here is worked out from
// dated records; no percentage is ever typed in or stored.

import { addDays, dayDiff, isoToLocalDate } from "./dates";
import { sortTasks } from "./ledger";
import { Commitment, TaskCount, TaskStep, TimeBlock } from "./types";

/** Days without anything finished before a task in progress is flagged. */
export const STALLED_AFTER = 7;
export const STRIP_DAYS = 14;
/** A task due within this many days is offered for today's list first. */
const DUE_SOON = 7;

export function stepsOf(steps: TaskStep[], taskId: string): TaskStep[] {
  return steps
    .filter((s) => s.commitment_id === taskId)
    .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
}

export function countsOf(counts: TaskCount[], taskId: string): TaskCount[] {
  return counts.filter((c) => c.commitment_id === taskId).sort((a, b) => a.counted_at.localeCompare(b.counted_at));
}

export interface Progress {
  /** What is being counted; "none" when the task has neither steps nor a number to reach. */
  by: "steps" | "count" | "none";
  done: number;
  total: number;
}

export function progressOf(task: Commitment, steps: TaskStep[], counts: TaskCount[]): Progress {
  if (task.count_target) {
    return { by: "count", done: countsOf(counts, task.id).reduce((sum, c) => sum + c.amount, 0), total: task.count_target };
  }
  const own = stepsOf(steps, task.id);
  if (own.length === 0) return { by: "none", done: 0, total: 0 };
  return { by: "steps", done: own.filter((s) => s.done_at).length, total: own.length };
}

/** "2 of 4 steps", "38 of 107". Empty when there is nothing to count. */
export function progressText(p: Progress): string {
  if (p.by === "none") return "";
  return `${p.done} of ${p.total}${p.by === "steps" ? (p.total === 1 ? " step" : " steps") : ""}`;
}

export type DayMark = "forward" | "time" | "none";

export interface Movement {
  /** The last 14 days, oldest first; the last one is today. */
  days: { day: string; mark: DayMark }[];
  note: string;
  /** In progress, but nothing finished for a week or more. */
  stalled: boolean;
}

/**
 * How a task has moved. A day counts as forward when a step was finished, the
 * count rose, or the task was completed; as time when only time was recorded.
 */
export function movementOf(task: Commitment, steps: TaskStep[], counts: TaskCount[], blocks: TimeBlock[], today: string): Movement {
  const forward = new Set<string>();
  for (const s of steps) if (s.commitment_id === task.id && s.done_at) forward.add(isoToLocalDate(s.done_at));
  for (const c of counts) if (c.commitment_id === task.id) forward.add(isoToLocalDate(c.counted_at));
  if (task.done && task.done_at) forward.add(isoToLocalDate(task.done_at));
  const worked = new Set<string>();
  for (const b of blocks) if (b.commitment_id === task.id && b.kind === "actual") worked.add(isoToLocalDate(b.starts_at));

  const days = Array.from({ length: STRIP_DAYS }, (_, i) => {
    const day = addDays(today, i - STRIP_DAYS + 1);
    return { day, mark: (forward.has(day) ? "forward" : worked.has(day) ? "time" : "none") as DayMark };
  });
  if (task.done) return { days, note: "Finished", stalled: false };

  const last = [...forward].filter((d) => d <= today).sort().pop();
  if (last) {
    const ago = dayDiff(last, today);
    if (ago >= STALLED_AFTER) return { days, note: `No movement for ${ago} days`, stalled: true };
    return { days, note: ago === 0 ? "Moved today" : ago === 1 ? "Moved yesterday" : `Moved ${ago} days ago`, stalled: false };
  }
  // Time has gone in but nothing has been finished yet: count from when the work began.
  const began = [...worked].filter((d) => d <= today).sort()[0];
  if (!began) return { days, note: "Not started", stalled: false };
  const ago = dayDiff(began, today);
  return ago >= STALLED_AFTER
    ? { days, note: `No movement for ${ago} days`, stalled: true }
    : { days, note: "Time recorded, nothing finished yet", stalled: false };
}

/**
 * Why a task is on today's list, or null when it is not:
 * its due date is here or past, time is booked for it today, a booked time went by
 * with nothing booked since, or it was starred. Only a star can be taken off by hand;
 * the others end when the task is done or its date or booking is moved.
 */
export type ListReason = "due" | "booked" | "missed" | "starred";

export function listReason(task: Commitment, blocks: TimeBlock[], today: string): ListReason | null {
  if (task.kind !== "task") return null;
  if (task.due_date && task.due_date <= today) return "due";
  const booked = blocks.filter((b) => b.commitment_id === task.id && b.kind === "planned").map((b) => isoToLocalDate(b.starts_at));
  if (booked.includes(today)) return "booked";
  if (booked.length > 0 && booked.every((day) => day < today)) return "missed";
  return task.starred_on && task.starred_on <= today ? "starred" : null;
}

/** Today's list: every open task with a reason to be there, then the ones finished today. */
export function todaysList(commitments: Commitment[], blocks: TimeBlock[], today: string): Commitment[] {
  const listed = commitments.filter((c) => listReason(c, blocks, today) !== null);
  const open = sortTasks(listed.filter((c) => !c.done));
  const done = listed
    .filter((c) => c.done && c.done_at && isoToLocalDate(c.done_at) === today)
    .sort((a, b) => (a.done_at as string).localeCompare(b.done_at as string));
  return [...open, ...done];
}

export function isCarriedOver(task: Commitment, today: string): boolean {
  return !task.done && Boolean(task.starred_on) && (task.starred_on as string) < today;
}

/** Open tasks to offer for today's list: due within a week first, then by priority. */
export function suggestions(tasks: Commitment[], blocks: TimeBlock[], today: string): Commitment[] {
  const soon = addDays(today, DUE_SOON);
  const rank = (t: Commitment) => (t.due_date && t.due_date <= soon ? 0 : 1);
  const open = sortTasks(tasks.filter((t) => t.kind === "task" && !t.done && listReason(t, blocks, today) === null));
  // Array sort is stable, so priority order holds inside each group.
  return open.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? (a.due_date as string).localeCompare(b.due_date as string) : 0));
}
