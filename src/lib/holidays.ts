// Path: src/lib/holidays.ts   Change type: NEW
// The eleven U.S. federal holidays, worked out for any year from the rules in
// 5 U.S.C. 6103, so there is no list to update each January. They are shown among
// the appointments as all-day items; nothing is saved as an entry.

import { addDays, parseLocalDate } from "./dates";

export interface Holiday {
  /** YYYY-MM-DD */
  day: string;
  name: string;
  /** True on the weekday taken off when the holiday itself falls on a weekend. */
  observed: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");
const date = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;

/** The nth Monday (1), Thursday (4)… of a month. */
function nth(year: number, month: number, weekday: number, n: number): string {
  const first = new Date(year, month - 1, 1).getDay();
  return date(year, month, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}

function lastMonday(year: number, month: number): string {
  const last = new Date(year, month, 0);
  return date(year, month, last.getDate() - ((last.getDay() + 6) % 7));
}

function actual(year: number): { day: string; name: string }[] {
  return [
    { day: date(year, 1, 1), name: "New Year's Day" },
    { day: nth(year, 1, 1, 3), name: "Martin Luther King Jr. Day" },
    { day: nth(year, 2, 1, 3), name: "Presidents' Day" },
    { day: lastMonday(year, 5), name: "Memorial Day" },
    { day: date(year, 6, 19), name: "Juneteenth" },
    { day: date(year, 7, 4), name: "Independence Day" },
    { day: nth(year, 9, 1, 1), name: "Labor Day" },
    { day: nth(year, 10, 1, 2), name: "Columbus Day" },
    { day: date(year, 11, 11), name: "Veterans Day" },
    { day: nth(year, 11, 4, 4), name: "Thanksgiving Day" },
    { day: date(year, 12, 25), name: "Christmas Day" },
  ];
}

/** Saturday is taken off on the Friday before, Sunday on the Monday after. */
function dayOff(day: string): string {
  const weekday = parseLocalDate(day).getDay();
  return weekday === 6 ? addDays(day, -1) : weekday === 0 ? addDays(day, 1) : day;
}

/** Every holiday date in a calendar year, in order, with the weekday off beside any that falls on a weekend. */
export function holidaysIn(year: number): Holiday[] {
  // Next year's New Year's Day can be taken off on December 31 of this one.
  return [...actual(year), ...actual(year + 1).slice(0, 1)]
    .flatMap(({ day, name }) => {
      const off = dayOff(day);
      return off === day ? [{ day, name, observed: false }] : [{ day, name, observed: false }, { day: off, name, observed: true }];
    })
    .filter((h) => h.day.startsWith(String(year)))
    .sort((a, b) => a.day.localeCompare(b.day));
}

export function holidaysOn(day: string): Holiday[] {
  return holidaysIn(Number(day.slice(0, 4))).filter((h) => h.day === day);
}

/** From a day to the end of the next calendar year, so next year's are always in the list. */
export function holidaysAhead(today: string): Holiday[] {
  const year = Number(today.slice(0, 4));
  return [...holidaysIn(year), ...holidaysIn(year + 1)].filter((h) => h.day >= today);
}

export const holidayLabel = (h: Holiday) => (h.observed ? `${h.name} (day off)` : h.name);
