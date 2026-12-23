// Path: src/lib/health.ts   Change type: NEW
// The health log: one check-in a day and dated weight and waist measurements.
// Everything here is worked out from the rows each time; nothing derived is stored.

import { addDays, weekStart } from "./dates";

export type PainLevel = "none" | "small" | "medium" | "large";
export const PAIN_LEVELS: PainLevel[] = ["none", "small", "medium", "large"];
export const PAIN_LABELS: Record<PainLevel, string> = { none: "None", small: "Small", medium: "Medium", large: "Large" };

export type PainArea = "pain_liver" | "pain_kidneys" | "pain_back";
export const PAIN_AREAS: { key: PainArea; label: string }[] = [
  { key: "pain_liver", label: "Liver" },
  { key: "pain_kidneys", label: "Kidneys" },
  { key: "pain_back", label: "Back" },
];

export interface HealthDay {
  day: string;
  pain_liver: PainLevel | null;
  pain_kidneys: PainLevel | null;
  pain_back: PainLevel | null;
  sleep_hours: number | null;
  rested: number | null;
  energy: number | null;
  mood: number | null;
  daily_steps: number | null;
  /** Logged before steps replaced it (migration 015). Shown for those days, no longer asked for. */
  movement_minutes: number | null;
  long_sitting: boolean | null;
  food_note: string | null;
  alcohol_drinks: number | null;
  water_glasses: number | null;
  note: string | null;
}

export interface HealthMeasure {
  id: string;
  measured_on: string;
  weight: number | null;
  waist: number | null;
}

export const HEALTH_DAY_COLS =
  "day,pain_liver,pain_kidneys,pain_back,sleep_hours,rested,energy,mood,daily_steps,movement_minutes,long_sitting,food_note,alcohol_drinks,water_glasses,note";

export function emptyDay(day: string): HealthDay {
  return {
    day, pain_liver: null, pain_kidneys: null, pain_back: null, sleep_hours: null, rested: null, energy: null, mood: null,
    daily_steps: null, movement_minutes: null, long_sitting: null, food_note: null, alcohol_drinks: null, water_glasses: null, note: null,
  };
}

/** True when nothing has been entered for the day. */
export function isBlank(d: HealthDay): boolean {
  return Object.entries(d).every(([key, value]) => key === "day" || value === null || value === "" || value === false);
}

/** The `count` dates ending on `end`, oldest first. */
export function datesEnding(end: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(end, i - (count - 1)));
}

function byDay(days: HealthDay[]): Map<string, HealthDay> {
  return new Map(days.map((d) => [d.day, d]));
}

/** One area's level on each date, null where nothing was logged. */
export function painStrip(days: HealthDay[], area: PainArea, dates: string[]): (PainLevel | null)[] {
  const map = byDay(days);
  return dates.map((date) => map.get(date)?.[area] ?? null);
}

export interface LevelCounts {
  none: number;
  small: number;
  medium: number;
  large: number;
  notLogged: number;
}

export function countLevels(levels: (PainLevel | null)[]): LevelCounts {
  const counts: LevelCounts = { none: 0, small: 0, medium: 0, large: 0, notLogged: 0 };
  for (const level of levels) {
    if (level === null) counts.notLogged += 1;
    else counts[level] += 1;
  }
  return counts;
}

/** A day counts as a harder day when the level is Medium or Large. */
export function isHarder(level: PainLevel | null): boolean {
  return level === "medium" || level === "large";
}

export interface Comparison {
  span: number;
  recentHarder: number;
  recentLogged: number;
  beforeHarder: number;
  beforeLogged: number;
}

/** Harder days in the last `span` days against the `span` days before them. */
export function recentAgainstBefore(days: HealthDay[], area: PainArea, end: string, span = 14): Comparison {
  const recent = painStrip(days, area, datesEnding(end, span));
  const before = painStrip(days, area, datesEnding(addDays(end, -span), span));
  const logged = (levels: (PainLevel | null)[]) => levels.filter((l) => l !== null).length;
  return {
    span,
    recentHarder: recent.filter(isHarder).length,
    recentLogged: logged(recent),
    beforeHarder: before.filter(isHarder).length,
    beforeLogged: logged(before),
  };
}

/** The comparison in a sentence, or why there isn't one yet. Counts only; it draws no conclusion. */
export function comparisonSentence(label: string, c: Comparison): string {
  if (c.recentLogged === 0) return `${label}: nothing logged in the last ${c.span} days.`;
  const recent = `${label}: Medium or Large on ${c.recentHarder} of the ${c.recentLogged} ${c.recentLogged === 1 ? "day" : "days"} logged in the last ${c.span}`;
  if (c.beforeLogged === 0) return `${recent}. Nothing was logged in the ${c.span} days before to compare.`;
  return `${recent}; ${c.beforeHarder} of ${c.beforeLogged} in the ${c.span} days before.`;
}

export function average(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length ? present.reduce((sum, v) => sum + v, 0) / present.length : null;
}

export interface WeekRow {
  weekOf: string;
  daysLogged: number;
  harder: Record<PainArea, number>;
  avgSleep: number | null;
  /** Average over the days that have a step count. */
  avgSteps: number | null;
  drinks: number;
}

/** One row per week (weeks start as they do elsewhere in the journal), newest first. */
export function weeklyRows(days: HealthDay[], dates: string[]): WeekRow[] {
  const map = byDay(days);
  const weeks = new Map<string, HealthDay[]>();
  for (const date of dates) {
    const key = weekStart(date);
    const logged = map.get(date);
    if (!weeks.has(key)) weeks.set(key, []);
    if (logged && !isBlank(logged)) weeks.get(key)!.push(logged);
  }
  return [...weeks.entries()]
    .map(([weekOf, logged]) => ({
      weekOf,
      daysLogged: logged.length,
      harder: {
        pain_liver: logged.filter((d) => isHarder(d.pain_liver)).length,
        pain_kidneys: logged.filter((d) => isHarder(d.pain_kidneys)).length,
        pain_back: logged.filter((d) => isHarder(d.pain_back)).length,
      },
      avgSleep: average(logged.map((d) => d.sleep_hours)),
      avgSteps: average(logged.map((d) => d.daily_steps)),
      drinks: logged.reduce((sum, d) => sum + (d.alcohol_drinks ?? 0), 0),
    }))
    .sort((a, b) => (a.weekOf < b.weekOf ? 1 : -1));
}

/** "6,240", or a dash when there is none. */
export function stepsText(steps: number | null): string {
  return steps === null ? "—" : Math.round(steps).toLocaleString("en-US");
}

/** First and latest value of one measure, and the change between them. */
export function measureChange(measures: HealthMeasure[], key: "weight" | "waist"): { first: HealthMeasure; latest: HealthMeasure; change: number } | null {
  const having = measures.filter((m) => m[key] !== null).sort((a, b) => (a.measured_on < b.measured_on ? -1 : 1));
  if (having.length < 2) return null;
  const first = having[0];
  const latest = having[having.length - 1];
  return { first, latest, change: Math.round(((latest[key] as number) - (first[key] as number)) * 10) / 10 };
}

/** "−3.5" or "+1.0", with a real minus sign. */
export function signed(value: number): string {
  return `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(1)}`;
}

/** A number typed into a field, or null when empty or out of range. */
export function numberOrNull(text: string, min: number, max: number, whole = false): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < min || value > max) return null;
  return whole ? Math.round(value) : Math.round(value * 10) / 10;
}

// ---------------------------------------------------------------
// Heart recovery tests
// ---------------------------------------------------------------

export type StopStyle = "standing" | "walking";
export const STOP_LABELS: Record<StopStyle, string> = { standing: "Stood still", walking: "Walked slowly" };

export interface HeartTest {
  id: string;
  tested_on: string;
  machine: string;
  effort_minutes: number | null;
  stop_style: StopStyle;
  resting_hr: number | null;
  peak_hr: number;
  hr_1min: number;
  hr_2min: number | null;
  effort_felt: number | null;
  note: string | null;
}

export const HEART_TEST_COLS = "id,tested_on,machine,effort_minutes,stop_style,resting_hr,peak_hr,hr_1min,hr_2min,effort_felt,note";

/** How far the heart rate fell in the first minute after stopping. */
export function dropAt1(t: HeartTest): number {
  return t.peak_hr - t.hr_1min;
}

/** How far it fell in two minutes, when the two-minute reading was taken. */
export function dropAt2(t: HeartTest): number | null {
  return t.hr_2min === null ? null : t.peak_hr - t.hr_2min;
}

/** Tests in date order, oldest first; the order they were entered settles a tie. */
export function inTestOrder(tests: HeartTest[]): HeartTest[] {
  return tests.map((t, i) => ({ t, i })).sort((a, b) => (a.t.tested_on === b.t.tested_on ? a.i - b.i : a.t.tested_on < b.t.tested_on ? -1 : 1)).map((x) => x.t);
}

const sameWay = (a: HeartTest, b: HeartTest) => a.machine.trim().toLowerCase() === b.machine.trim().toLowerCase() && a.stop_style === b.stop_style;

/**
 * The tests done the same way as the most recent one: same machine, same way of stopping.
 * Only these are drawn on one line, because a different machine or a different stop
 * changes the numbers for reasons that have nothing to do with fitness.
 */
export function comparableTests(tests: HeartTest[]): HeartTest[] {
  const ordered = inTestOrder(tests);
  const latest = ordered[ordered.length - 1];
  return latest ? ordered.filter((t) => sameWay(t, latest)) : [];
}

/** "Treadmill tests where you stood still (5 of 7 tests)". */
export function comparableNote(tests: HeartTest[]): string {
  const shown = comparableTests(tests);
  if (shown.length === 0) return "";
  const latest = shown[shown.length - 1];
  const how = latest.stop_style === "standing" ? "stood still" : "walked slowly";
  const scope = shown.length === tests.length ? "" : ` (${shown.length} of ${tests.length} tests; the others were done differently)`;
  return `${latest.machine.trim()} tests where you ${how} afterward${scope}`;
}

/** One test in a sentence, for the list and the printed page. */
export function testSentence(t: HeartTest): string {
  const two = dropAt2(t);
  return `${t.peak_hr} at the end, ${t.hr_1min} after 1 minute (down ${dropAt1(t)})${two === null ? "" : `, ${t.hr_2min} after 2 minutes (down ${two})`}`;
}
