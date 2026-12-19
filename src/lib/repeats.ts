// Path: src/lib/repeats.ts   Change type: NEW
// Which dates a repeating entry falls on. Pure date arithmetic on local calendar dates.

import { addDays, dayDiff, parseLocalDate } from "./dates";

export type Frequency = "daily" | "weekdays" | "weekly" | "monthly" | "yearly";

export interface RepeatRule {
  frequency: Frequency;
  /** Every N days, weeks, months or years. Ignored for weekdays. */
  every: number;
  starts_on: string;
  ends_on: string | null;
}

/** The choices offered in the entry sheet. */
export const REPEAT_CHOICES: { id: string; label: string; frequency: Frequency; every: number }[] = [
  { id: "daily", label: "Every day", frequency: "daily", every: 1 },
  { id: "weekdays", label: "Every weekday", frequency: "weekdays", every: 1 },
  { id: "weekly", label: "Every week", frequency: "weekly", every: 1 },
  { id: "biweekly", label: "Every 2 weeks", frequency: "weekly", every: 2 },
  { id: "monthly", label: "Every month", frequency: "monthly", every: 1 },
  { id: "quarterly", label: "Every 3 months", frequency: "monthly", every: 3 },
  { id: "yearly", label: "Every year", frequency: "yearly", every: 1 },
];

export function repeatLabel(rule: Pick<RepeatRule, "frequency" | "every">): string {
  return REPEAT_CHOICES.find((c) => c.frequency === rule.frequency && c.every === rule.every)?.label ?? "Repeats";
}

/** How far ahead occurrences are created, in days, so they show on the Week and Year screens. */
export function horizonDays(frequency: Frequency): number {
  if (frequency === "daily" || frequency === "weekdays") return 35;
  if (frequency === "weekly") return 100;
  return 400;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The date `months` after `start`, keeping the day of month; a day that doesn't exist becomes the month's last day. */
function addMonths(start: string, months: number): string {
  const [y, m, d] = start.split("-").map(Number);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const last = new Date(year, month, 0).getDate();
  return `${year}-${pad(month)}-${pad(Math.min(d, last))}`;
}

/** Every date the rule falls on from `from` to `to`, both included, oldest first. */
export function occurrences(rule: RepeatRule, from: string, to: string): string[] {
  const first = rule.starts_on > from ? rule.starts_on : from;
  const last = rule.ends_on && rule.ends_on < to ? rule.ends_on : to;
  if (first > last) return [];
  const every = Math.max(1, rule.every);
  const dates: string[] = [];

  if (rule.frequency === "daily" || rule.frequency === "weekdays" || rule.frequency === "weekly") {
    const step = rule.frequency === "weekly" ? 7 * every : rule.frequency === "daily" ? every : 1;
    // Jump to the first occurrence on or after `first`.
    const gap = dayDiff(rule.starts_on, first);
    let day = addDays(rule.starts_on, Math.ceil(gap / step) * step);
    for (; day <= last; day = addDays(day, step)) {
      const weekday = parseLocalDate(day).getDay();
      if (rule.frequency !== "weekdays" || (weekday !== 0 && weekday !== 6)) dates.push(day);
    }
    return dates;
  }

  const stepMonths = rule.frequency === "yearly" ? 12 * every : every;
  for (let n = 0; ; n += 1) {
    const day = addMonths(rule.starts_on, n * stepMonths);
    if (day > last) return dates;
    if (day >= first) dates.push(day);
  }
}
