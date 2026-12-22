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
  "day,pain_liver,pain_kidneys,pain_back,sleep_hours,rested,energy,mood,movement_minutes,long_sitting,food_note,alcohol_drinks,water_glasses,note";

export function emptyDay(day: string): HealthDay {
  return {
    day, pain_liver: null, pain_kidneys: null, pain_back: null, sleep_hours: null, rested: null, energy: null, mood: null,
    movement_minutes: null, long_sitting: null, food_note: null, alcohol_drinks: null, water_glasses: null, note: null,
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
  movementMinutes: number;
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
      movementMinutes: logged.reduce((sum, d) => sum + (d.movement_minutes ?? 0), 0),
      drinks: logged.reduce((sum, d) => sum + (d.alcohol_drinks ?? 0), 0),
    }))
    .sort((a, b) => (a.weekOf < b.weekOf ? 1 : -1));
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
