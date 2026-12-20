// Path: src/lib/journal.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { byCategory, journalDay, JournalRow, spanEnding, weekSheet } from "./journal";
import { Commitment, TimeBlock } from "./types";

const at = (day: string, time: string) => new Date(`${day}T${time}:00`).toISOString();
const c = (id: string): Commitment => ({
  id, kind: "log", title: id, area_id: null, person: null, location: null, notes: null, due_date: null, priority_flag: null,
  delegated_to: null, done: true, done_at: null, sent_to_outlook_at: null, created_at: "", updated_at: "",
});
const b = (id: string, cid: string, day: string, from: string, to: string | null, kind: "actual" | "planned" = "actual"): TimeBlock => ({
  id, commitment_id: cid, kind, starts_at: at(day, from), ends_at: to ? at(day, to) : null,
});
const D = "2026-12-21";
const commitments = [c("calls"), c("visit"), c("admin")];
const cats: Record<string, string[]> = { calls: ["L3", "Meetings"], visit: ["L3"], admin: [] };
const names = (x: Commitment) => cats[x.id] ?? [];

describe("the journal day", () => {
  const blocks = [
    b("2", "visit", D, "10:00", "11:30"),
    b("1", "calls", D, "09:00", "09:50"),      // a 10-minute pause before the visit: too short to name
    b("3", "admin", D, "13:00", "13:30"),      // 11:30 to 1:00 unlogged
    b("4", "visit", D, "15:00", "16:00", "planned"),
    b("5", "admin", "2026-12-22", "09:00", "10:00"),
  ];
  const day = journalDay(commitments, blocks, D);

  it("lists logged time in order and names the gaps worth naming", () => {
    expect(day.rows.map((r) => (r.type === "gap" ? `gap ${r.minutes}` : `${r.commitment.id} ${r.minutes}`))).toEqual(["calls 50", "visit 90", "gap 90", "admin 30"]);
    expect(day.loggedMinutes).toBe(170);
    expect(day.gapMinutes).toBe(90);
  });
  it("does not call overlapping time a gap", () => {
    const overlap = journalDay(commitments, [b("1", "calls", D, "09:00", "12:00"), b("2", "visit", D, "10:00", "10:30"), b("3", "admin", D, "12:10", "12:30")], D);
    expect(overlap.rows.every((r) => r.type === "block")).toBe(true);
  });
  it("counts a running timer up to now", () => {
    const running = journalDay(commitments, [b("1", "calls", D, "09:00", null)], D, new Date(`${D}T09:20:00`));
    expect(running.rows[0]).toMatchObject({ minutes: 20, running: true });
  });
  it("splits each entry evenly across its categories", () => {
    const shares = byCategory(day.rows.filter((r): r is JournalRow => r.type === "block"), names);
    expect(shares).toEqual([{ label: "L3", minutes: 115 }, { label: "No category", minutes: 30 }, { label: "Meetings", minutes: 25 }]);
    expect(shares.reduce((sum, s) => sum + s.minutes, 0)).toBe(day.loggedMinutes);
  });
  it("builds the week timesheet", () => {
    const sheet = weekSheet(commitments, blocks, "2026-12-20", names);
    expect(sheet.days).toHaveLength(7);
    expect(sheet.rows.map((r) => [r.label, r.total])).toEqual([["L3", 115], ["No category", 90], ["Meetings", 25]]);
    expect(sheet.rows[1].minutes).toEqual([0, 30, 60, 0, 0, 0, 0]);
    expect(sheet.dayTotals).toEqual([0, 170, 60, 0, 0, 0, 0]);
    expect(sheet.total).toBe(230);
  });
  it("works out a stretch that ends at a given time", () => {
    expect(spanEnding(D, "10:15", 45)).toEqual({ start: "09:30", end: "10:15" });
    expect(spanEnding(D, "00:20", 60)).toEqual({ start: "00:00", end: "00:20" });
  });
});
