// Path: src/lib/health.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import {
  HealthDay, HealthMeasure, average, comparisonSentence, countLevels, datesEnding, emptyDay, isBlank, measureChange,
  numberOrNull, painStrip, recentAgainstBefore, signed, stepsText, weeklyRows,
} from "./health";
import { addDays } from "./dates";

const day = (date: string, over: Partial<HealthDay>): HealthDay => ({ ...emptyDay(date), ...over });

describe("the health log", () => {
  it("lists dates oldest first, ending on the day asked for", () => {
    expect(datesEnding("2026-12-21", 3)).toEqual(["2026-12-19", "2026-12-20", "2026-12-21"]);
    expect(datesEnding("2027-01-01", 2)).toEqual(["2026-12-31", "2027-01-01"]);
  });

  it("knows a day with nothing entered", () => {
    expect(isBlank(emptyDay("2026-12-21"))).toBe(true);
    expect(isBlank(day("2026-12-21", { long_sitting: false, food_note: "" }))).toBe(true);
    expect(isBlank(day("2026-12-21", { pain_back: "none" }))).toBe(false);
    expect(isBlank(day("2026-12-21", { water_glasses: 0 }))).toBe(false);
  });

  it("lays one area out day by day, leaving unlogged days empty", () => {
    const days = [day("2026-12-19", { pain_back: "large" }), day("2026-12-21", { pain_back: "none", pain_liver: "small" })];
    const dates = datesEnding("2026-12-21", 3);
    expect(painStrip(days, "pain_back", dates)).toEqual(["large", null, "none"]);
    expect(painStrip(days, "pain_liver", dates)).toEqual([null, null, "small"]);
    expect(countLevels(painStrip(days, "pain_back", dates))).toEqual({ none: 1, small: 0, medium: 0, large: 1, notLogged: 1 });
  });

  it("compares the last two weeks with the two before, counting only logged days", () => {
    const end = "2026-12-21";
    const days: HealthDay[] = [];
    // The 14 days before: 10 logged, 6 of them Medium or Large.
    for (let i = 0; i < 10; i++) days.push(day(addDays(end, -27 + i), { pain_back: i < 6 ? "large" : "small" }));
    // The last 14: 12 logged, 3 of them Medium or Large.
    for (let i = 0; i < 12; i++) days.push(day(addDays(end, -13 + i), { pain_back: i < 3 ? "medium" : "none" }));
    const c = recentAgainstBefore(days, "pain_back", end);
    expect(c).toEqual({ span: 14, recentHarder: 3, recentLogged: 12, beforeHarder: 6, beforeLogged: 10 });
    expect(comparisonSentence("Back", c)).toBe("Back: Medium or Large on 3 of the 12 days logged in the last 14; 6 of 10 in the 14 days before.");
    expect(comparisonSentence("Liver", recentAgainstBefore(days, "pain_liver", end))).toBe("Liver: nothing logged in the last 14 days.");
    const onlyRecent = recentAgainstBefore(days.slice(10), "pain_back", end);
    expect(comparisonSentence("Back", onlyRecent)).toContain("Nothing was logged in the 14 days before to compare.");
  });

  it("sums each week without storing anything", () => {
    const days = [
      day("2026-12-14", { pain_back: "medium", sleep_hours: 6, daily_steps: 4000, alcohol_drinks: 1 }),
      day("2026-12-15", { pain_back: "none", pain_liver: "large", sleep_hours: 8, daily_steps: 7001 }),
      day("2026-12-21", { pain_kidneys: "medium", sleep_hours: 7 }),
    ];
    const rows = weeklyRows(days, datesEnding("2026-12-21", 14));
    expect(rows[0].weekOf > rows[rows.length - 1].weekOf).toBe(true);
    const total = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((sum, r) => sum + pick(r), 0);
    expect(total((r) => r.daysLogged)).toBe(3);
    expect(total((r) => r.harder.pain_back)).toBe(1);
    expect(total((r) => r.harder.pain_liver)).toBe(1);
    expect(total((r) => r.harder.pain_kidneys)).toBe(1);
    expect(total((r) => r.drinks)).toBe(1);
    const withTwo = rows.find((r) => r.daysLogged === 2);
    if (withTwo) expect(withTwo.avgSleep).toBe(7);
    if (withTwo) expect(stepsText(withTwo.avgSteps)).toBe("5,501");
    // A day with no step count is left out of the average, not counted as zero.
    expect(rows.find((r) => r.daysLogged === 1)?.avgSteps ?? null).toBeNull();
  });

  it("averages only what was entered", () => {
    expect(average([6, null, 8])).toBe(7);
    expect(average([null, null])).toBeNull();
  });

  it("shows the change in weight and waist from the first measurement to the latest", () => {
    const measures: HealthMeasure[] = [
      { id: "b", measured_on: "2026-12-21", weight: 208.5, waist: null },
      { id: "a", measured_on: "2026-12-01", weight: 212, waist: 40 },
      { id: "c", measured_on: "2026-12-14", weight: null, waist: 39.5 },
    ];
    expect(measureChange(measures, "weight")?.change).toBe(-3.5);
    expect(measureChange(measures, "waist")?.change).toBe(-0.5);
    expect(measureChange(measures.slice(0, 1), "weight")).toBeNull();
    expect(signed(-3.5)).toBe("−3.5");
    expect(signed(1)).toBe("+1.0");
  });

  it("reads numbers typed into the form and refuses ones out of range", () => {
    expect(numberOrNull("7.25", 0, 24)).toBe(7.3);
    expect(numberOrNull(" 30 ", 0, 1440, true)).toBe(30);
    expect(numberOrNull("", 0, 24)).toBeNull();
    expect(numberOrNull("25", 0, 24)).toBeNull();
    expect(numberOrNull("abc", 0, 24)).toBeNull();
  });
});

import { HeartTest, comparableNote, comparableTests, dropAt1, dropAt2, inTestOrder, testSentence } from "./health";

const heart = (id: string, tested_on: string, over: Partial<HeartTest> = {}): HeartTest => ({
  id, tested_on, machine: "Treadmill", effort_minutes: 10, stop_style: "standing", resting_hr: null,
  peak_hr: 140, hr_1min: 118, hr_2min: 104, effort_felt: null, note: null, ...over,
});

describe("heart recovery tests", () => {
  it("works out the drops from the readings", () => {
    const t = heart("a", "2026-12-21");
    expect(dropAt1(t)).toBe(22);
    expect(dropAt2(t)).toBe(36);
    expect(dropAt2(heart("b", "2026-12-21", { hr_2min: null }))).toBeNull();
    expect(testSentence(t)).toBe("140 at the end, 118 after 1 minute (down 22), 104 after 2 minutes (down 36)");
    expect(testSentence(heart("b", "2026-12-21", { hr_2min: null }))).toBe("140 at the end, 118 after 1 minute (down 22)");
  });

  it("puts tests in date order whatever order they arrive in", () => {
    const tests = [heart("c", "2026-12-21"), heart("a", "2026-12-07"), heart("b", "2026-12-14")];
    expect(inTestOrder(tests).map((t) => t.id)).toEqual(["a", "b", "c"]);
  });

  it("draws only tests done the same way as the latest one", () => {
    const tests = [
      heart("a", "2026-12-01"),
      heart("b", "2026-12-08", { machine: "Bike" }),
      heart("c", "2026-12-15", { stop_style: "walking" }),
      heart("d", "2026-12-22", { machine: " treadmill " }),
    ];
    expect(comparableTests(tests).map((t) => t.id)).toEqual(["a", "d"]);
    expect(comparableNote(tests)).toBe("treadmill tests where you stood still afterward (2 of 4 tests; the others were done differently)");
    expect(comparableNote(tests.slice(0, 1))).toBe("Treadmill tests where you stood still afterward");
    expect(comparableTests([])).toEqual([]);
  });
});
