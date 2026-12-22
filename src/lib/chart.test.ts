// Path: src/lib/chart.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { layoutChart, nearestIndex, niceStep, niceTicks, yFor } from "./chart";

describe("chart geometry", () => {
  it("chooses round steps", () => {
    expect(niceStep(30)).toBe(10);
    expect(niceStep(9)).toBe(5);
    expect(niceStep(4)).toBe(2);
    expect(niceStep(0.6)).toBe(0.2);
  });

  it("makes axis values that enclose the data", () => {
    expect(niceTicks([18, 24, 31])).toEqual([15, 20, 25, 30, 35]);
    const weight = niceTicks([208.5, 212]);
    expect(weight[0]).toBeLessThanOrEqual(208.5);
    expect(weight[weight.length - 1]).toBeGreaterThanOrEqual(212);
    const flat = niceTicks([7, 7, 7]);
    expect(flat[0]).toBeLessThan(7);
    expect(flat[flat.length - 1]).toBeGreaterThan(7);
  });

  it("places points by date, so a gap in logging is a gap in time", () => {
    const layout = layoutChart([
      { date: "2026-12-01", value: 20 },
      { date: "2026-12-02", value: 22 },
      { date: "2026-12-11", value: 30 },
    ]);
    expect(layout.xs[0]).toBe(layout.left);
    expect(layout.xs[2]).toBe(layout.right);
    expect(layout.xs[1] - layout.xs[0]).toBeCloseTo((layout.right - layout.left) / 10, 0);
    expect(layout.ys[2]).toBeLessThan(layout.ys[0]); // a higher value sits higher on the page
    expect(layout.path.startsWith("M")).toBe(true);
    expect(layout.path.split("L")).toHaveLength(3);
    expect(yFor(layout, layout.ticks[0])).toBe(layout.bottom);
    expect(yFor(layout, layout.ticks[layout.ticks.length - 1])).toBe(layout.top);
  });

  it("centres a single point and keeps every point inside the plot", () => {
    const one = layoutChart([{ date: "2026-12-01", value: 5 }]);
    expect(one.xs[0]).toBe((one.left + one.right) / 2);
    const many = layoutChart([{ date: "2026-01-01", value: -3 }, { date: "2026-06-01", value: 140 }, { date: "2026-12-01", value: 60 }]);
    for (const y of many.ys) {
      expect(y).toBeGreaterThanOrEqual(many.top);
      expect(y).toBeLessThanOrEqual(many.bottom);
    }
  });

  it("finds the point nearest the pointer", () => {
    expect(nearestIndex([10, 50, 90], 12)).toBe(0);
    expect(nearestIndex([10, 50, 90], 69)).toBe(1);
    expect(nearestIndex([10, 50, 90], 71)).toBe(2);
  });
});
