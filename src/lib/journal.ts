// Path: src/lib/journal.ts   Change type: NEW
// The journal: where the time went. Everything here is read from actual time
// blocks; nothing is stored.

import { addDays, combine, isoToLocalDate } from "./dates";
import { Commitment, TimeBlock } from "./types";

export interface JournalRow {
  type: "block";
  block: TimeBlock;
  commitment: Commitment;
  start: Date;
  end: Date;
  minutes: number;
  running: boolean;
}

export interface GapRow {
  type: "gap";
  start: Date;
  end: Date;
  minutes: number;
}

export interface JournalDay {
  rows: (JournalRow | GapRow)[];
  /** Minutes logged, counting overlapping blocks each in full. */
  loggedMinutes: number;
  gapMinutes: number;
}

/** Gaps shorter than this between two logged blocks are not worth naming. */
export const MIN_GAP_MINUTES = 15;

/**
 * A day's logged time in order, with the unlogged stretches between the first
 * and last block marked. A block belongs to the day it starts on.
 */
export function journalDay(commitments: Commitment[], blocks: TimeBlock[], day: string, now: Date = new Date()): JournalDay {
  const byId = new Map(commitments.map((c) => [c.id, c]));
  const logged: JournalRow[] = [];
  for (const block of blocks) {
    if (block.kind !== "actual" || isoToLocalDate(block.starts_at) !== day) continue;
    const commitment = byId.get(block.commitment_id);
    if (!commitment) continue;
    const start = new Date(block.starts_at);
    const end = block.ends_at ? new Date(block.ends_at) : now;
    logged.push({ type: "block", block, commitment, start, end, minutes: Math.max(0, (end.getTime() - start.getTime()) / 60_000), running: block.ends_at === null });
  }
  logged.sort((a, b) => a.start.getTime() - b.start.getTime());

  const rows: (JournalRow | GapRow)[] = [];
  let covered = 0; // the latest end time seen so far
  let gapMinutes = 0;
  for (const row of logged) {
    if (covered > 0 && row.start.getTime() - covered >= MIN_GAP_MINUTES * 60_000) {
      const minutes = (row.start.getTime() - covered) / 60_000;
      rows.push({ type: "gap", start: new Date(covered), end: row.start, minutes });
      gapMinutes += minutes;
    }
    rows.push(row);
    covered = Math.max(covered, row.end.getTime());
  }
  return { rows, loggedMinutes: logged.reduce((sum, r) => sum + r.minutes, 0), gapMinutes };
}

export interface ShareRow {
  label: string;
  minutes: number;
}

/** A day's or week's logged minutes by category, each entry split evenly across its categories. */
export function byCategory(rows: JournalRow[], categoryNames: (c: Commitment) => string[]): ShareRow[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const names = categoryNames(row.commitment);
    const labels = names.length > 0 ? names : ["No category"];
    for (const label of labels) totals.set(label, (totals.get(label) ?? 0) + row.minutes / labels.length);
  }
  return [...totals.entries()].map(([label, minutes]) => ({ label, minutes })).sort((a, b) => b.minutes - a.minutes || a.label.localeCompare(b.label));
}

export interface WeekSheet {
  days: string[];
  rows: { label: string; minutes: number[]; total: number }[];
  dayTotals: number[];
  total: number;
}

/** The timesheet: categories down the side, the week's seven days across, allocated minutes in each cell. */
export function weekSheet(commitments: Commitment[], blocks: TimeBlock[], firstDay: string, categoryNames: (c: Commitment) => string[], now: Date = new Date()): WeekSheet {
  const days = Array.from({ length: 7 }, (_, i) => addDays(firstDay, i));
  const table = new Map<string, number[]>();
  days.forEach((day, i) => {
    const logged = journalDay(commitments, blocks, day, now).rows.filter((r): r is JournalRow => r.type === "block");
    for (const share of byCategory(logged, categoryNames)) {
      const cells = table.get(share.label) ?? Array(7).fill(0);
      cells[i] += share.minutes;
      table.set(share.label, cells);
    }
  });
  const rows = [...table.entries()]
    .map(([label, minutes]) => ({ label, minutes, total: minutes.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
  const dayTotals = days.map((_, i) => rows.reduce((sum, r) => sum + r.minutes[i], 0));
  return { days, rows, dayTotals, total: dayTotals.reduce((a, b) => a + b, 0) };
}

/** The start and end of a stretch that ends at `endTime` and lasts `minutes`, kept within the day. */
export function spanEnding(day: string, endTime: string, minutes: number): { start: string; end: string } {
  const end = combine(day, endTime);
  const dayStart = combine(day, "00:00");
  const start = new Date(Math.max(dayStart.getTime(), end.getTime() - minutes * 60_000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return { start: `${pad(start.getHours())}:${pad(start.getMinutes())}`, end: endTime };
}

/** Now as HH:MM, rounded down to five minutes. */
export function nowTime(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(now.getHours())}:${pad(now.getMinutes() - (now.getMinutes() % 5))}`;
}
