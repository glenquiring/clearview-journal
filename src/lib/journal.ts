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
export function byCategory(rows: JournalRow[], categoryNames: (c: Commitment) => string[], none = "No category"): ShareRow[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const names = categoryNames(row.commitment);
    const labels = names.length > 0 ? names : [none];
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

// ---------------------------------------------------------------
// The timesheet report: one page for a supervisor
// ---------------------------------------------------------------

export interface TimesheetColumn {
  key: string;
  /** Two short lines, such as "Mon" / "21" or "Week of" / "Dec 20". */
  top: string;
  bottom: string;
}

export interface Timesheet {
  columns: TimesheetColumn[];
  byWeek: boolean;
  rows: { label: string; minutes: number[]; total: number }[];
  columnTotals: number[];
  total: number;
  daysWithTime: number;
  entries: number;
  /** How many contacts of each kind were logged. Counts only: no names. */
  contacts: Partial<Record<NonNullable<Commitment["contact_type"]>, number>>;
}

/** The most days shown one column each; longer periods are shown by week. */
export const MAX_DAY_COLUMNS = 14;

/**
 * Logged time for a period, categories down the side. Up to two weeks shows a
 * column per day; longer shows a column per week (Sunday to Saturday, cut to
 * the period). An entry with several categories is split evenly between them.
 */
export function timesheet(
  commitments: Commitment[],
  blocks: TimeBlock[],
  from: string,
  to: string,
  categoryNames: (c: Commitment) => string[],
  now: Date = new Date(),
  /** The row for time with no label, such as "No category" or "No tag". */
  none = "No category",
): Timesheet {
  const days: string[] = [];
  for (let d = from; d <= to && days.length < 800; d = addDays(d, 1)) days.push(d);
  const byWeek = days.length > MAX_DAY_COLUMNS;
  const short = (d: string, options: Intl.DateTimeFormatOptions) => combine(d, "12:00").toLocaleDateString("en-US", options);
  const sunday = (d: string) => addDays(d, -combine(d, "12:00").getDay());

  const columns: TimesheetColumn[] = [];
  const columnOf = new Map<string, number>();
  for (const d of days) {
    const key = byWeek ? sunday(d) : d;
    if (!columns.some((c) => c.key === key)) {
      const starts = key < from ? from : key;
      columns.push(byWeek ? { key, top: "Week of", bottom: short(starts, { month: "short", day: "numeric" }) } : { key, top: short(d, { weekday: "short" }), bottom: short(d, { month: "numeric", day: "numeric" }) });
    }
    columnOf.set(d, columns.findIndex((c) => c.key === key));
  }

  const table = new Map<string, number[]>();
  const contacts: Timesheet["contacts"] = {};
  const counted = new Set<string>();
  let daysWithTime = 0;
  for (const d of days) {
    const logged = journalDay(commitments, blocks, d, now).rows.filter((r): r is JournalRow => r.type === "block");
    if (logged.some((r) => r.minutes > 0)) daysWithTime += 1;
    for (const row of logged) {
      if (counted.has(row.commitment.id)) continue;
      counted.add(row.commitment.id);
      const kind = row.commitment.contact_type;
      if (kind) contacts[kind] = (contacts[kind] ?? 0) + 1;
    }
    for (const share of byCategory(logged, categoryNames, none)) {
      const cells = table.get(share.label) ?? Array(columns.length).fill(0);
      cells[columnOf.get(d) as number] += share.minutes;
      table.set(share.label, cells);
    }
  }
  const rows = [...table.entries()]
    .map(([label, minutes]) => ({ label, minutes, total: minutes.reduce((a, b) => a + b, 0) }))
    .filter((r) => r.total >= 0.5) // under half a minute would print as zero
    .sort((a, b) => (a.label === none ? 1 : b.label === none ? -1 : a.label.localeCompare(b.label)));
  const columnTotals = columns.map((_, i) => rows.reduce((sum, r) => sum + r.minutes[i], 0));
  return { columns, byWeek, rows, columnTotals, total: columnTotals.reduce((a, b) => a + b, 0), daysWithTime, entries: counted.size, contacts };
}

/** Minutes as hours for a timesheet: "1.25" in decimal, or "1:15". Empty for zero. */
export function sheetHours(minutes: number, decimal: boolean): string {
  if (minutes <= 0) return "";
  if (decimal) return (Math.round((minutes / 60) * 100) / 100).toFixed(2);
  const whole = Math.round(minutes);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

// ---------------------------------------------------------------
// The timesheet as a list of entries, grouped and subtotaled
// ---------------------------------------------------------------

export interface SheetLine {
  key: string;
  day: string;
  start: Date;
  end: Date;
  minutes: number;
  commitment: Commitment;
  categories: string[];
  subcategories: string[];
  tags: string[];
}

/** Every stretch of logged time in the period, oldest first. */
export function sheetLines(
  commitments: Commitment[],
  blocks: TimeBlock[],
  from: string,
  to: string,
  categoryNames: (c: Commitment) => string[],
  tagNames: (c: Commitment) => string[],
  now: Date = new Date(),
  subcategoryNames: (c: Commitment) => string[] = () => [],
): SheetLine[] {
  const lines: SheetLine[] = [];
  for (let d = from, n = 0; d <= to && n < 800; d = addDays(d, 1), n += 1) {
    for (const row of journalDay(commitments, blocks, d, now).rows) {
      if (row.type !== "block" || row.minutes < 0.5) continue;
      lines.push({ key: row.block.id, day: d, start: row.start, end: row.end, minutes: row.minutes, commitment: row.commitment, categories: categoryNames(row.commitment), subcategories: subcategoryNames(row.commitment), tags: tagNames(row.commitment) });
    }
  }
  return lines;
}

export type SheetLabel = "category" | "subcategory" | "tag";
export type SheetArrange = SheetLabel | "day";
/** The one category or tag a report was narrowed to. */
export interface SheetFocus {
  kind: SheetLabel;
  name: string;
}

export interface SheetGroup {
  label: string;
  minutes: number;
  /** `minutes` is this line's part of the group: the whole stretch, or its even share. */
  lines: { line: SheetLine; minutes: number }[];
}

/**
 * Groups the lines by category, by tag or by day, with a subtotal each.
 * A line with several categories appears once under each, with an even share
 * of its time, so the subtotals add up to the time logged. When the report is
 * narrowed to one category or tag, only that one is reported: its group alone,
 * and only its share of each line.
 */
export function groupSheet(lines: SheetLine[], arrange: SheetArrange, focus: SheetFocus | null): SheetGroup[] {
  const groups = new Map<string, SheetGroup>();
  const put = (label: string, line: SheetLine, minutes: number) => {
    const group = groups.get(label) ?? { label, minutes: 0, lines: [] };
    group.minutes += minutes;
    group.lines.push({ line, minutes });
    groups.set(label, group);
  };
  const labelsOf = (line: SheetLine, kind: SheetLabel) => (kind === "category" ? line.categories : kind === "subcategory" ? line.subcategories : line.tags);
  /** The part of a line that belongs to the focus, or all of it when there is none. */
  const focusShare = (line: SheetLine) => (focus ? line.minutes / Math.max(1, labelsOf(line, focus.kind).length) : line.minutes);

  for (const line of lines) {
    if (focus && !labelsOf(line, focus.kind).includes(focus.name)) continue;
    if (arrange === "day") {
      put(line.day, line, focusShare(line));
      continue;
    }
    if (focus && focus.kind === arrange) {
      put(focus.name, line, focusShare(line));
      continue;
    }
    const own = labelsOf(line, arrange);
    const labels = own.length > 0 ? own : [`No ${arrange}`];
    // Under a focus of the other kind, only the focus's share of the line is divided.
    for (const label of labels) put(label, line, focusShare(line) / labels.length);
  }
  const none = (label: string) => label === "No category" || label === "No subcategory" || label === "No tag";
  return [...groups.values()].sort((a, b) => (none(a.label) ? 1 : none(b.label) ? -1 : a.label.localeCompare(b.label)));
}
