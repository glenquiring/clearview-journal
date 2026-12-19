// Path: src/lib/ledger.ts   Change type: NEW
// Pure ledger math. Every number the app shows is derived here from
// commitments and time blocks; nothing is stored as a total.

import { dayDiff, isoToLocalDate } from "./dates";
import { Commitment, FLAG_ORDER, TimeBlock } from "./types";

/** Length of one block in minutes. A running block is measured up to `now`. */
export function blockMinutes(b: TimeBlock, now: Date = new Date()): number {
  const end = b.ends_at ? new Date(b.ends_at).getTime() : now.getTime();
  return Math.max(0, (end - new Date(b.starts_at).getTime()) / 60_000);
}

export function sumMinutes(blocks: TimeBlock[], now: Date = new Date()): number {
  return blocks.reduce((total, b) => total + blockMinutes(b, now), 0);
}

export function blocksOf(
  blocks: TimeBlock[],
  commitmentId: string,
  kind?: TimeBlock["kind"],
): TimeBlock[] {
  return blocks
    .filter((b) => b.commitment_id === commitmentId && (!kind || b.kind === kind))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

export function runningBlock(blocks: TimeBlock[]): TimeBlock | undefined {
  return blocks.find((b) => b.kind === "actual" && b.ends_at === null);
}

export type AgendaStatus = "running" | "done" | "planned";

export interface AgendaRow {
  commitment: Commitment;
  /** Block that places the row on the day: planned if there is one, else the first actual. */
  anchor: TimeBlock;
  plannedMinutes: number;
  /** Actual minutes recorded on this day only. */
  actualMinutes: number;
  status: AgendaStatus;
}

/**
 * The agenda for one local day: every commitment with a planned or actual
 * block starting that day, in time order.
 */
export function buildAgenda(
  commitments: Commitment[],
  blocks: TimeBlock[],
  day: string,
  now: Date = new Date(),
): AgendaRow[] {
  const todays = blocks.filter((b) => isoToLocalDate(b.starts_at) === day);
  const byCommitment = new Map<string, TimeBlock[]>();
  for (const b of todays) {
    const list = byCommitment.get(b.commitment_id) ?? [];
    list.push(b);
    byCommitment.set(b.commitment_id, list);
  }
  const rows: AgendaRow[] = [];
  for (const [id, list] of byCommitment) {
    const commitment = commitments.find((c) => c.id === id);
    if (!commitment) continue;
    list.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const planned = list.filter((b) => b.kind === "planned");
    const actual = list.filter((b) => b.kind === "actual");
    const running = actual.some((b) => b.ends_at === null);
    rows.push({
      commitment,
      anchor: planned[0] ?? actual[0],
      plannedMinutes: sumMinutes(planned, now),
      actualMinutes: sumMinutes(actual, now),
      status: running ? "running" : commitment.done || (actual.length > 0 && planned.length === 0) ? "done" : "planned",
    });
  }
  return rows.sort((a, b) => a.anchor.starts_at.localeCompare(b.anchor.starts_at));
}

/** Open tasks: priority flag first, then due date, then oldest first. */
export function sortTasks(tasks: Commitment[]): Commitment[] {
  const tier = (c: Commitment) =>
    c.priority_flag ? FLAG_ORDER.indexOf(c.priority_flag) : FLAG_ORDER.indexOf("annual_plan");
  return [...tasks].sort((a, b) => {
    const t = tier(a) - tier(b);
    if (t !== 0) return t;
    if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
    if (a.due_date) return -1;
    if (b.due_date) return 1;
    return a.created_at.localeCompare(b.created_at);
  });
}

export function openTasks(commitments: Commitment[]): Commitment[] {
  return sortTasks(commitments.filter((c) => c.kind === "task" && !c.done));
}

/** Days overdue (positive) for a task with a due date before `today`; otherwise 0. */
export function daysOverdue(c: Commitment, today: string): number {
  if (!c.due_date || c.done) return 0;
  return Math.max(0, dayDiff(c.due_date, today));
}

/** Upcoming milestones on or after `fromDay`, soonest first. */
export function upcomingMilestones(commitments: Commitment[], fromDay: string): Commitment[] {
  return commitments
    .filter((c) => c.kind === "milestone" && !c.done && c.due_date !== null && c.due_date >= fromDay)
    .sort((a, b) => (a.due_date as string).localeCompare(b.due_date as string));
}
