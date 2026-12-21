// Path: src/lib/reports.ts   Change type: NEW
// Report math. Every figure is added up from commitments, time blocks and
// expense lines for the chosen dates; nothing is stored as a total.

import { addDays, isoToLocalDate, weekStart } from "./dates";
import { blockMinutes } from "./ledger";
import { Commitment, ExpenseLine, TimeBlock } from "./types";

export type Preset = "today" | "this_week" | "last_week" | "this_month" | "last_month" | "this_year" | "fiscal_year" | "custom";

export const PRESET_LABELS: Record<Preset, string> = {
  today: "Today",
  this_week: "This week",
  last_week: "Last week",
  this_month: "This month",
  last_month: "Last month",
  this_year: "This year",
  fiscal_year: "Fiscal year",
  custom: "Custom",
};

export interface DateRange {
  /** Both ends are included, as YYYY-MM-DD. */
  from: string;
  to: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (year: number, month1: number) => new Date(year, month1, 0).getDate();

/** The dates a preset covers, given today's local date. Fiscal years run July to June. */
export function presetRange(preset: Exclude<Preset, "custom">, today: string): DateRange {
  const [y, m] = today.split("-").map(Number);
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "this_week":
      return { from: weekStart(today), to: addDays(weekStart(today), 6) };
    case "last_week":
      return { from: addDays(weekStart(today), -7), to: addDays(weekStart(today), -1) };
    case "this_month":
      return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDay(y, m))}` };
    case "last_month": {
      const py = m === 1 ? y - 1 : y;
      const pm = m === 1 ? 12 : m - 1;
      return { from: `${py}-${pad(pm)}-01`, to: `${py}-${pad(pm)}-${pad(lastDay(py, pm))}` };
    }
    case "this_year":
      return { from: `${y}-01-01`, to: `${y}-12-31` };
    case "fiscal_year": {
      const start = m >= 7 ? y : y - 1;
      return { from: `${start}-07-01`, to: `${start + 1}-06-30` };
    }
  }
}

export const inRange = (day: string, range: DateRange) => day >= range.from && day <= range.to;

export interface ReportFilters {
  areaId: string;
  tagId: string;
}

export interface TimeRow {
  label: string;
  plannedMinutes: number;
  actualMinutes: number;
}

export interface TimeEntry {
  day: string;
  title: string;
  area: string;
  person: string;
  plannedMinutes: number;
  actualMinutes: number;
}

/** Actual time for one category, counted two ways. */
export interface CategoryRow {
  label: string;
  /** The full length of every entry that carries the category. */
  touchedMinutes: number;
  /** Each entry's length split evenly across its categories, so the column adds up to the total. */
  allocatedMinutes: number;
}

export interface TimeReport {
  plannedMinutes: number;
  actualMinutes: number;
  byArea: TimeRow[];
  byTag: TimeRow[];
  byCategory: CategoryRow[];
  byPerson: TimeRow[];
  /** One row per commitment per day, oldest first. */
  entries: TimeEntry[];
}

interface Lookups {
  areaName: (c: Commitment) => string;
  tagNames: (c: Commitment) => string[];
  /** Optional so older callers still work; without it every entry is "No category". */
  categoryNames?: (c: Commitment) => string[];
  hasTag: (c: Commitment, tagId: string) => boolean;
}

function addTo(map: Map<string, TimeRow>, label: string, kind: TimeBlock["kind"], minutes: number) {
  const row = map.get(label) ?? { label, plannedMinutes: 0, actualMinutes: 0 };
  if (kind === "planned") row.plannedMinutes += minutes;
  else row.actualMinutes += minutes;
  map.set(label, row);
}

const sorted = (map: Map<string, TimeRow>) =>
  [...map.values()].sort((a, b) => b.actualMinutes - a.actualMinutes || b.plannedMinutes - a.plannedMinutes || a.label.localeCompare(b.label));

/** Planned and actual time for blocks that start inside the range. A commitment with several tags counts under each. */
export function timeReport(
  commitments: Commitment[],
  blocks: TimeBlock[],
  range: DateRange,
  filters: ReportFilters,
  lookups: Lookups,
  now: Date = new Date(),
): TimeReport {
  const byId = new Map(commitments.map((c) => [c.id, c]));
  const byArea = new Map<string, TimeRow>();
  const byTag = new Map<string, TimeRow>();
  const byPerson = new Map<string, TimeRow>();
  const byCategory = new Map<string, CategoryRow>();
  const entries = new Map<string, TimeEntry>();
  let plannedMinutes = 0;
  let actualMinutes = 0;

  for (const block of blocks) {
    const day = isoToLocalDate(block.starts_at);
    const c = byId.get(block.commitment_id);
    if (!c || !inRange(day, range)) continue;
    if (filters.areaId && c.area_id !== filters.areaId) continue;
    if (filters.tagId && !lookups.hasTag(c, filters.tagId)) continue;
    const minutes = blockMinutes(block, now);
    if (block.kind === "planned") plannedMinutes += minutes;
    else actualMinutes += minutes;
    addTo(byArea, lookups.areaName(c) || "No area", block.kind, minutes);
    const tags = lookups.tagNames(c);
    for (const tag of tags.length > 0 ? tags : ["No tag"]) addTo(byTag, tag, block.kind, minutes);
    if (c.person) addTo(byPerson, c.person, block.kind, minutes);
    if (block.kind === "actual") {
      const named = lookups.categoryNames?.(c) ?? [];
      const categories = named.length > 0 ? named : ["No category"];
      for (const label of categories) {
        const row = byCategory.get(label) ?? { label, touchedMinutes: 0, allocatedMinutes: 0 };
        row.touchedMinutes += minutes;
        row.allocatedMinutes += minutes / categories.length;
        byCategory.set(label, row);
      }
    }
    const key = `${day}|${c.id}`;
    const entry = entries.get(key) ?? { day, title: c.title, area: lookups.areaName(c), person: c.person ?? "", plannedMinutes: 0, actualMinutes: 0 };
    if (block.kind === "planned") entry.plannedMinutes += minutes;
    else entry.actualMinutes += minutes;
    entries.set(key, entry);
  }

  return {
    plannedMinutes,
    actualMinutes,
    byArea: sorted(byArea),
    byTag: sorted(byTag),
    byPerson: sorted(byPerson),
    byCategory: [...byCategory.values()].filter((row) => row.touchedMinutes > 0).sort((a, b) => b.allocatedMinutes - a.allocatedMinutes || a.label.localeCompare(b.label)),
    entries: [...entries.values()].sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title)),
  };
}

export interface TaskReport {
  created: number;
  completed: number;
  /** Tasks created in the range that are also done, as a share of those created; null when none were created. */
  completionRate: number | null;
  openNow: number;
  overdueNow: number;
}

/** Task counts for the range. "Now" figures describe open tasks as of today, within the same filters. */
export function taskReport(commitments: Commitment[], range: DateRange, filters: ReportFilters, lookups: Lookups, today: string): TaskReport {
  const tasks = commitments.filter(
    (c) => c.kind === "task" && (!filters.areaId || c.area_id === filters.areaId) && (!filters.tagId || lookups.hasTag(c, filters.tagId)),
  );
  const created = tasks.filter((t) => inRange(isoToLocalDate(t.created_at), range));
  const completed = tasks.filter((t) => t.done && t.done_at && inRange(isoToLocalDate(t.done_at), range));
  const open = tasks.filter((t) => !t.done);
  return {
    created: created.length,
    completed: completed.length,
    completionRate: created.length === 0 ? null : created.filter((t) => t.done).length / created.length,
    openNow: open.length,
    overdueNow: open.filter((t) => t.due_date !== null && t.due_date < today).length,
  };
}

/** Expense lines dated inside the range, within the area filter. Expense lines have no tags. */
export function expensesInRange(lines: ExpenseLine[], range: DateRange, filters: ReportFilters): ExpenseLine[] {
  return lines.filter((l) => inRange(l.spent_on, range) && (!filters.areaId || l.area_id === filters.areaId));
}

/** A whole-number percentage for a bar, never over 100. */
export function share(part: number, whole: number): number {
  return whole <= 0 ? 0 : Math.min(100, Math.round((part / whole) * 100));
}
