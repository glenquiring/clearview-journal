// Path: src/lib/categories.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { timeReport } from "./reports";
import { Commitment, TimeBlock } from "./types";

const at = (day: string, time: string) => new Date(`${day}T${time}:00`).toISOString();
const c = (id: string): Commitment => ({
  id, kind: "task", title: id, area_id: null, person: null, location: null, notes: null, due_date: null, priority_flag: null,
  delegated_to: null, done: false, done_at: null, sent_to_outlook_at: null, created_at: at("2026-12-01", "08:00"), updated_at: at("2026-12-01", "08:00"),
});
const b = (id: string, commitment_id: string, from: string, to: string, kind: "actual" | "planned" = "actual"): TimeBlock => ({
  id, commitment_id, kind, starts_at: at("2026-12-17", from), ends_at: at("2026-12-17", to),
});

describe("time by category", () => {
  // call: 60 min under two categories; visit: 90 min under one; admin: 30 min under none.
  const cats: Record<string, string[]> = { call: ["Giving Tuesday", "Second gift"], visit: ["Renewal"], admin: [] };
  const lookups = { areaName: () => "", tagNames: () => [], hasTag: () => false, categoryNames: (x: Commitment) => cats[x.id] ?? [] };
  const blocks = [b("1", "call", "09:00", "10:00"), b("2", "visit", "10:00", "11:30"), b("3", "admin", "13:00", "13:30"), b("4", "visit", "15:00", "17:00", "planned")];
  const r = timeReport([c("call"), c("visit"), c("admin")], blocks, { from: "2026-12-01", to: "2026-12-31" }, { areaId: "", tagId: "" }, lookups);
  const row = (label: string) => r.byCategory.find((x) => x.label === label);

  it("counts touched time in full under each category", () => {
    expect(row("Giving Tuesday")?.touchedMinutes).toBe(60);
    expect(row("Second gift")?.touchedMinutes).toBe(60);
    expect(row("Renewal")?.touchedMinutes).toBe(90);
  });
  it("splits allocated time evenly, so it adds up to the actual total", () => {
    expect(row("Giving Tuesday")?.allocatedMinutes).toBe(30);
    expect(row("Second gift")?.allocatedMinutes).toBe(30);
    expect(row("Renewal")?.allocatedMinutes).toBe(90);
    expect(row("No category")?.allocatedMinutes).toBe(30);
    expect(r.byCategory.reduce((sum, x) => sum + x.allocatedMinutes, 0)).toBe(r.actualMinutes);
    expect(r.actualMinutes).toBe(180);
  });
  it("leaves planned time out and lists the largest share first", () => {
    expect(r.plannedMinutes).toBe(120);
    expect(r.byCategory.map((x) => x.label)).toEqual(["Renewal", "Giving Tuesday", "No category", "Second gift"]);
  });
  it("puts everything under No category when no lookup is given", () => {
    const plain = timeReport([c("call")], [b("1", "call", "09:00", "10:00")], { from: "2026-12-01", to: "2026-12-31" }, { areaId: "", tagId: "" }, { areaName: () => "", tagNames: () => [], hasTag: () => false });
    expect(plain.byCategory).toEqual([{ label: "No category", touchedMinutes: 60, allocatedMinutes: 60 }]);
  });
});
