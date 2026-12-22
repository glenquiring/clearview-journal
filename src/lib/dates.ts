// Path: src/lib/dates.ts   Change type: REPLACEMENT (Phase 2: adds week and month helpers)
// All calendar-day logic uses the device's LOCAL date. Never derive a day
// from toISOString(): that is UTC and rolls to "tomorrow" in the afternoon
// in California (the Time Journal date bug).

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD. */
export function localDateStr(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight for a YYYY-MM-DD string. */
export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Local Date from a YYYY-MM-DD date and an HH:MM time. */
export function combine(dateStr: string, time: string): Date {
  const [h, min] = time.split(":").map(Number);
  const d = parseLocalDate(dateStr);
  d.setHours(h, min, 0, 0);
  return d;
}

export function addDays(dateStr: string, n: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + n);
  return localDateStr(d);
}

/**
 * For a date that has already passed: the next time that month and day comes round,
 * on or after `today`. Null when the date is today or later, or is not a real date.
 * Used to catch a future appointment saved with last year's or this year's number.
 */
export function sameDayAhead(dateStr: string, today: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || dateStr >= today) return null;
  const month = Number(dateStr.slice(5, 7));
  const dayOfMonth = Number(dateStr.slice(8, 10));
  for (let year = Number(today.slice(0, 4)); year <= Number(today.slice(0, 4)) + 8; year++) {
    const candidate = new Date(year, month - 1, dayOfMonth);
    // February 29 only exists in leap years; skip the years it would roll into March.
    if (candidate.getMonth() !== month - 1) continue;
    const text = localDateStr(candidate);
    if (text >= today) return text;
  }
  return null;
}

/** Whole days from a to b (b - a), by local calendar date. */
export function dayDiff(a: string, b: string): number {
  const ms = parseLocalDate(b).getTime() - parseLocalDate(a).getTime();
  return Math.round(ms / 86_400_000);
}

/** Local date of an ISO timestamp. */
export function isoToLocalDate(iso: string): string {
  return localDateStr(new Date(iso));
}

/** HH:MM (24h) of an ISO timestamp, for <input type="time">. */
export function isoToTimeInput(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "9:00" / "2:30" clock label, 12-hour without am/pm suffix clutter. */
export function fmtClock(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours() % 12 || 12;
  const suffix = d.getHours() < 12 ? "a" : "p";
  return `${h}:${pad(d.getMinutes())}${suffix}`;
}

/** Minutes as "h:mm". */
export function fmtDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  return `${Math.floor(m / 60)}:${pad(m % 60)}`;
}

/** Seconds as "h:mm:ss" for a running timer. */
export function fmtElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export function fmtLongDate(dateStr: string): string {
  return parseLocalDate(dateStr).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function fmtShortDate(dateStr: string): string {
  return parseLocalDate(dateStr).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** The Sunday that starts the week containing `dateStr`. */
export function weekStart(dateStr: string): string {
  return addDays(dateStr, -parseLocalDate(dateStr).getDay());
}

/** "Mon 21" for a day heading. */
export function fmtWeekday(dateStr: string): string {
  return parseLocalDate(dateStr).toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
}

/** "December 2026" from a year and a 0-based month. */
export function fmtMonthYear(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

/** "YYYY-MM" key for a year and 0-based month, matching the start of a YYYY-MM-DD date. */
export function monthKey(year: number, month: number): string {
  return `${year}-${pad(month + 1)}`;
}
