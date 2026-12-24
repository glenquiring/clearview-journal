// Path: src/lib/ledger.ts   Change type: REPLACEMENT (Phase 2 additions at the end)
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

/**
 * The blocks to show. A booking on a day after its task was finished drops out of the
 * schedule and the planned hours; the record stays, so reopening the task brings it back.
 */
export function currentBlocks(commitments: Commitment[], blocks: TimeBlock[]): TimeBlock[] {
  const finished = new Map(
    commitments.filter((c) => c.kind === "task" && c.done && c.done_at).map((c) => [c.id, isoToLocalDate(c.done_at as string)]),
  );
  return blocks.filter((b) => {
    const day = b.kind === "planned" ? finished.get(b.commitment_id) : undefined;
    return day === undefined || isoToLocalDate(b.starts_at) <= day;
  });
}

/** The planned block that matters now: the next one not yet over, else the latest. */
export function nextPlanned(blocks: TimeBlock[], commitmentId: string, now: Date = new Date()): TimeBlock | undefined {
  const planned = blocksOf(blocks, commitmentId, "planned");
  return planned.find((b) => b.ends_at && new Date(b.ends_at) > now) ?? planned[planned.length - 1];
}

/** What is already planned at the same time as `span`, soonest first. */
export function clashes(commitments: Commitment[], blocks: TimeBlock[], span: { start: Date; end: Date }, exceptId?: string): { commitment: Commitment; block: TimeBlock }[] {
  const byId = new Map(commitments.filter((c) => !c.done).map((c) => [c.id, c]));
  return blocks
    .filter((b) => b.kind === "planned" && b.ends_at && b.commitment_id !== exceptId && new Date(b.starts_at) < span.end && new Date(b.ends_at) > span.start)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .flatMap((block) => {
      const commitment = byId.get(block.commitment_id);
      return commitment ? [{ commitment, block }] : [];
    });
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

// ---------------------------------------------------------------
// Phase 2: week, year plan, tasks by priority, tags, search
// ---------------------------------------------------------------

/** Minutes of one kind of block that start on a local day. */
export function minutesOnDay(blocks: TimeBlock[], day: string, kind: TimeBlock["kind"], now: Date = new Date()): number {
  return sumMinutes(blocks.filter((b) => b.kind === kind && isoToLocalDate(b.starts_at) === day), now);
}

/** Milestones and dated tasks that fall on a local day. */
export function dueOn(commitments: Commitment[], day: string): Commitment[] {
  return commitments
    .filter((c) => c.due_date === day && (c.kind === "milestone" || c.kind === "task"))
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title));
}

/**
 * Appointments that take the whole day: a date and no planned time. They add nothing
 * to planned hours, because a day away is not 24 hours of work.
 */
export function allDayOn(commitments: Commitment[], blocks: TimeBlock[], day: string): Commitment[] {
  return commitments
    .filter((c) => c.due_date === day && isAllDay(c, blocks))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export function isAllDay(c: Commitment, blocks: TimeBlock[]): boolean {
  return c.kind === "appointment" && c.due_date !== null && !blocks.some((b) => b.commitment_id === c.id && b.kind === "planned");
}

export type YearMode = "fiscal" | "calendar";

/** The plan year a date belongs to. A fiscal year is named for the calendar year it starts in (July). */
export function planYearOf(dateStr: string, mode: YearMode): number {
  const [y, m] = dateStr.split("-").map(Number);
  return mode === "fiscal" && m < 7 ? y - 1 : y;
}

/** The twelve months of a plan year as { year, month } with a 0-based month. */
export function planMonths(startYear: number, mode: YearMode): { year: number; month: number }[] {
  const first = mode === "fiscal" ? 6 : 0;
  return Array.from({ length: 12 }, (_, i) => {
    const index = first + i;
    return { year: startYear + Math.floor(index / 12), month: index % 12 };
  });
}

/** Tasks in priority tiers, in order; a task with no flag sits with Annual plan. */
export function tasksByTier(tasks: Commitment[]): { flag: NonNullable<Commitment["priority_flag"]>; tasks: Commitment[] }[] {
  return FLAG_ORDER.map((flag) => ({
    flag,
    tasks: sortTasks(tasks.filter((t) => (t.priority_flag ?? "annual_plan") === flag)),
  })).filter((group) => group.tasks.length > 0);
}

/** How many commitments carry each tag. */
export function tagUsage(links: { tag_id: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const link of links) counts.set(link.tag_id, (counts.get(link.tag_id) ?? 0) + 1);
  return counts;
}

/** The local date that best places a commitment in time: its plan, else its due date, else its first actual time, else when it was created. */
export function commitmentDate(c: Commitment, blocks: TimeBlock[]): string {
  const own = blocksOf(blocks, c.id);
  const planned = own.find((b) => b.kind === "planned");
  if (planned) return isoToLocalDate(planned.starts_at);
  if (c.due_date) return c.due_date;
  if (own[0]) return isoToLocalDate(own[0].starts_at);
  return isoToLocalDate(c.created_at);
}

export interface SearchFilters {
  text: string;
  kind: Commitment["kind"] | "";
  areaId: string;
  tagId: string;
  status: "open" | "done" | "all";
}

/** Commitments matching every filter, newest first. Every word typed must appear somewhere in the entry. */
export function searchCommitments(
  commitments: Commitment[],
  blocks: TimeBlock[],
  links: { commitment_id: string; tag_id: string }[],
  tagNames: Map<string, string>,
  filters: SearchFilters,
): Commitment[] {
  const words = filters.text.toLowerCase().split(/\s+/).filter(Boolean);
  const tagsOf = new Map<string, string[]>();
  for (const link of links) {
    const list = tagsOf.get(link.commitment_id) ?? [];
    list.push(link.tag_id);
    tagsOf.set(link.commitment_id, list);
  }
  return commitments
    .filter((c) => {
      if (filters.kind && c.kind !== filters.kind) return false;
      if (filters.areaId && c.area_id !== filters.areaId) return false;
      if (filters.status === "open" && c.done) return false;
      if (filters.status === "done" && !c.done) return false;
      const tagIds = tagsOf.get(c.id) ?? [];
      if (filters.tagId && !tagIds.includes(filters.tagId)) return false;
      if (words.length === 0) return true;
      const haystack = [c.title, c.person, c.location, c.notes, c.delegated_to, ...tagIds.map((id) => tagNames.get(id))]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return words.every((w) => haystack.includes(w));
    })
    .sort((a, b) => commitmentDate(b, blocks).localeCompare(commitmentDate(a, blocks)));
}

// ---------------------------------------------------------------
// Phase 7: repeating entries in task lists
// ---------------------------------------------------------------

/**
 * Task lists show a repeating task's occurrences that are due by today, plus
 * only the next one coming when none is due. The rest wait on their own dates.
 */
export function withoutFutureRepeats(tasks: Commitment[], today: string): Commitment[] {
  const dueNow = new Set(tasks.filter((t) => t.repeat_id && !t.done && (t.repeat_on ?? "") <= today).map((t) => t.repeat_id));
  const next = new Map<string, string>();
  for (const t of tasks) {
    if (!t.repeat_id || t.done || !t.repeat_on || t.repeat_on <= today || dueNow.has(t.repeat_id)) continue;
    const seen = next.get(t.repeat_id);
    if (!seen || t.repeat_on < seen) next.set(t.repeat_id, t.repeat_on);
  }
  return tasks.filter((t) => !t.repeat_id || t.done || (t.repeat_on ?? "") <= today || next.get(t.repeat_id) === t.repeat_on);
}

export interface UpcomingAppointment {
  commitment: Commitment;
  /** Its planned time; null when it takes the whole day. */
  block: TimeBlock | null;
  /** The local date it starts on. */
  day: string;
  /** True when this is the next occurrence of an appointment that repeats. */
  repeats: boolean;
}

/**
 * Every appointment still ahead, soonest first, from `fromDay` on.
 * An appointment that repeats is listed once, at its next occurrence, so a weekly
 * meeting does not bury the one-off appointment six months out.
 */
export function upcomingAppointments(commitments: Commitment[], blocks: TimeBlock[], fromDay: string): UpcomingAppointment[] {
  const byId = new Map(commitments.filter((c) => c.kind === "appointment").map((c) => [c.id, c]));
  const rows: UpcomingAppointment[] = [];
  for (const block of blocks) {
    if (block.kind !== "planned") continue;
    const commitment = byId.get(block.commitment_id);
    if (!commitment) continue;
    const day = isoToLocalDate(block.starts_at);
    if (day < fromDay) continue;
    rows.push({ commitment, block, day, repeats: Boolean(commitment.repeat_id) });
  }
  const timed = new Set(blocks.filter((b) => b.kind === "planned").map((b) => b.commitment_id));
  for (const commitment of byId.values()) {
    const day = commitment.due_date;
    if (day && day >= fromDay && !timed.has(commitment.id)) rows.push({ commitment, block: null, day, repeats: Boolean(commitment.repeat_id) });
  }
  // By day; within a day, all-day ones first, then by time.
  rows.sort((a, b) => a.day.localeCompare(b.day) || (a.block?.starts_at ?? "").localeCompare(b.block?.starts_at ?? ""));
  const seenRepeat = new Set<string>();
  return rows.filter((row) => {
    const repeat = row.commitment.repeat_id;
    if (!repeat) return true;
    if (seenRepeat.has(repeat)) return false;
    seenRepeat.add(repeat);
    return true;
  });
}

/** The same list split by month, in order, for a heading per month. */
export function groupByMonth(rows: UpcomingAppointment[]): { key: string; rows: UpcomingAppointment[] }[] {
  const groups: { key: string; rows: UpcomingAppointment[] }[] = [];
  for (const row of rows) {
    const key = row.day.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(row);
    else groups.push({ key, rows: [row] });
  }
  return groups;
}

/** "in 3 days", "tomorrow", "in 26 weeks": how far off a day is, in the plainest unit. */
export function howFarOff(day: string, today: string): string {
  const days = dayDiff(today, day);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 14) return `in ${days} days`;
  if (days < 70) return `in ${Math.round(days / 7)} weeks`;
  return `in ${Math.round(days / 30.44)} months`;
}

export interface UpcomingItem {
  commitment: Commitment;
  /** The local date it falls on. */
  day: string;
  /** When it starts, for an appointment or booked time; null for an all-day appointment, a task due or a milestone, which have no time of day. */
  startsAt: string | null;
  what: "appointment" | "task" | "booked" | "milestone";
  repeats: boolean;
}

/**
 * Everything pinned to a date from `today` on, soonest first: appointments, milestones,
 * open tasks with a due date, and time booked for a task. Within a day, untimed items come first, then by time.
 * Anything that repeats is listed once, at its next date.
 */
export function upcomingItems(commitments: Commitment[], blocks: TimeBlock[], today: string): UpcomingItem[] {
  const items: UpcomingItem[] = upcomingAppointments(commitments, blocks, today).map((row) => ({
    commitment: row.commitment, day: row.day, startsAt: row.block?.starts_at ?? null, what: "appointment", repeats: row.repeats,
  }));
  const openTask = new Map(commitments.filter((c) => c.kind === "task" && !c.done).map((c) => [c.id, c]));
  for (const b of blocks) {
    const commitment = b.kind === "planned" ? openTask.get(b.commitment_id) : undefined;
    const day = isoToLocalDate(b.starts_at);
    if (commitment && day >= today) items.push({ commitment, day, startsAt: b.starts_at, what: "booked", repeats: false });
  }
  const dated = commitments.filter((c) => (c.kind === "task" || c.kind === "milestone") && !c.done && c.due_date && c.due_date >= today);
  const seenRepeat = new Set<string>();
  for (const c of [...dated].sort((a, b) => ((a.due_date as string) < (b.due_date as string) ? -1 : 1))) {
    if (c.repeat_id) {
      if (seenRepeat.has(c.repeat_id)) continue;
      seenRepeat.add(c.repeat_id);
    }
    items.push({ commitment: c, day: c.due_date as string, startsAt: null, what: c.kind === "milestone" ? "milestone" : "task", repeats: Boolean(c.repeat_id) });
  }
  return items.sort((a, b) => {
    if (a.day !== b.day) return a.day < b.day ? -1 : 1;
    if (a.startsAt === null || b.startsAt === null) return a.startsAt === b.startsAt ? a.commitment.title.localeCompare(b.commitment.title) : a.startsAt === null ? -1 : 1;
    return a.startsAt < b.startsAt ? -1 : a.startsAt > b.startsAt ? 1 : 0;
  });
}

/** Any list of dated rows split by month, in order. */
export function byMonth<T extends { day: string }>(rows: T[]): { key: string; rows: T[] }[] {
  const groups: { key: string; rows: T[] }[] = [];
  for (const row of rows) {
    const key = row.day.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(row);
    else groups.push({ key, rows: [row] });
  }
  return groups;
}
