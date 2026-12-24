// Path: src/lib/holidays.test.ts   Change type: NEW
// Expected dates are from OPM's published list, read December 23, 2026.
import { describe, expect, it } from "vitest";
import { holidaysIn, holidaysOn } from "./holidays";

/** The weekday off for each holiday, as OPM lists it. */
const off = (year: number) => {
  const all = holidaysIn(year);
  return all.filter((h) => h.observed || !all.some((o) => o.observed && o.name === h.name)).map((h) => h.day);
};

describe("federal holidays", () => {
  it("matches OPM for 2027, including December 31 for New Year's Day 2028", () => {
    expect(holidaysIn(2027).map((h) => `${h.day} ${h.name}${h.observed ? " off" : ""}`)).toEqual([
      "2027-01-01 New Year's Day", "2027-01-18 Martin Luther King Jr. Day", "2027-02-15 Presidents' Day", "2027-05-31 Memorial Day",
      "2027-06-18 Juneteenth off", "2027-06-19 Juneteenth", "2027-07-04 Independence Day", "2027-07-05 Independence Day off",
      "2027-09-06 Labor Day", "2027-10-11 Columbus Day", "2027-11-11 Veterans Day", "2027-11-25 Thanksgiving Day",
      "2027-12-24 Christmas Day off", "2027-12-25 Christmas Day", "2027-12-31 New Year's Day off",
    ]);
  });
  it("matches OPM for 2026", () => {
    expect(off(2026)).toEqual(["2026-01-01", "2026-01-19", "2026-02-16", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07", "2026-10-12", "2026-11-11", "2026-11-26", "2026-12-25"]);
  });
  it("finds the holiday on a day", () => {
    expect(holidaysOn("2027-07-05")).toEqual([{ day: "2027-07-05", name: "Independence Day", observed: true }]);
    expect(holidaysOn("2027-07-06")).toEqual([]);
  });
});

import { holidaysAhead } from "./holidays";

it("lists what is left of this year and all of next", () => {
  const days = holidaysAhead("2026-12-24").map((h) => h.day);
  expect(days[0]).toBe("2026-12-25");
  expect(days[days.length - 1]).toBe("2027-12-31");
  expect(days).toHaveLength(16);
});
