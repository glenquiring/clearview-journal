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

import { sheetHours, timesheet } from "./journal";

describe("the timesheet report", () => {
  const visit: Commitment = { ...c("visit"), contact_type: "visit", person: "Someone" };
  const call: Commitment = { ...c("calls"), contact_type: "call" };
  const list = [call, visit, c("admin")];
  const blocks = [
    b("1", "calls", "2026-12-21", "09:00", "10:00"),
    b("2", "calls", "2026-12-22", "09:00", "09:30"),   // the same call entry logged twice counts as one contact
    b("3", "visit", "2026-12-22", "13:00", "14:30"),
    b("4", "admin", "2026-12-23", "08:00", "08:45"),
    b("5", "admin", "2027-01-04", "08:00", "10:00"),
    b("6", "visit", "2026-12-24", "13:00", "14:00", "planned"),
  ];

  it("shows a column per day for up to two weeks", () => {
    const sheet = timesheet(list, blocks, "2026-12-20", "2026-12-26", names);
    expect(sheet.byWeek).toBe(false);
    expect(sheet.columns.map((x) => `${x.top} ${x.bottom}`)).toEqual(["Sun 12/20", "Mon 12/21", "Tue 12/22", "Wed 12/23", "Thu 12/24", "Fri 12/25", "Sat 12/26"]);
    expect(sheet.rows.map((r) => [r.label, r.total])).toEqual([["L3", 135], ["Meetings", 45], ["No category", 45]]);
    expect(sheet.rows[0].minutes).toEqual([0, 30, 105, 0, 0, 0, 0]);
    expect(sheet.columnTotals).toEqual([0, 60, 120, 45, 0, 0, 0]);
    expect(sheet.total).toBe(225);
    expect(sheet.daysWithTime).toBe(3);
    expect(sheet.entries).toBe(3);
    expect(sheet.contacts).toEqual({ call: 1, visit: 1 });
  });
  it("shows a column per week for longer periods, cut to the period", () => {
    const sheet = timesheet(list, blocks, "2026-12-21", "2027-01-05", names);
    expect(sheet.byWeek).toBe(true);
    expect(sheet.columns.map((x) => `${x.top} ${x.bottom}`)).toEqual(["Week of Dec 21", "Week of Dec 27", "Week of Jan 3"]);
    expect(sheet.columnTotals).toEqual([225, 0, 120]);
    expect(sheet.rows.find((r) => r.label === "No category")?.minutes).toEqual([45, 0, 120]);
  });
  it("can be arranged by tag, with its own row for untagged time", () => {
    const tags: Record<string, string[]> = { calls: ["donor-contact"], visit: ["donor-contact", "stewardship"] };
    const sheet = timesheet(list, blocks, "2026-12-20", "2026-12-26", (x) => tags[x.id] ?? [], new Date(), "No tag");
    expect(sheet.rows.map((r) => [r.label, r.total])).toEqual([["donor-contact", 135], ["stewardship", 45], ["No tag", 45]]);
    expect(sheet.total).toBe(225);
  });
  it("is empty when nothing was logged", () => {
    const sheet = timesheet(list, [], "2026-12-20", "2026-12-26", names);
    expect(sheet.rows).toEqual([]);
    expect(sheet.total).toBe(0);
  });
  it("writes hours for a timesheet", () => {
    expect([sheetHours(75, true), sheetHours(20, true), sheetHours(75, false), sheetHours(0, true)]).toEqual(["1.25", "0.33", "1:15", ""]);
  });
});

import { groupSheet, sheetLines } from "./journal";

describe("the timesheet list", () => {
  // calls: L3 + Meetings, tag donor-contact. visit: L3, tags donor-contact + stewardship. admin: nothing.
  const tags: Record<string, string[]> = { calls: ["donor-contact"], visit: ["donor-contact", "stewardship"] };
  const blocks = [
    b("1", "calls", "2026-12-21", "09:00", "10:00"),
    b("2", "visit", "2026-12-22", "13:00", "14:30"),
    b("3", "admin", "2026-12-22", "08:00", "08:30"),
    b("4", "visit", "2026-12-23", "13:00", "14:00", "planned"),
    b("5", "admin", "2026-12-30", "08:00", "09:00"),
  ];
  const lines = sheetLines(commitments, blocks, "2026-12-20", "2026-12-26", names, (x) => tags[x.id] ?? []);
  const shape = (groups: ReturnType<typeof groupSheet>) => groups.map((g) => [g.label, g.minutes, g.lines.map((l) => `${l.line.commitment.id} ${l.minutes}`)]);

  it("lists logged time in the period, oldest first", () => {
    expect(lines.map((l) => [l.day, l.commitment.id, l.minutes])).toEqual([["2026-12-21", "calls", 60], ["2026-12-22", "admin", 30], ["2026-12-22", "visit", 90]]);
  });
  it("groups by category, sharing a line between its categories", () => {
    const groups = groupSheet(lines, "category", null);
    expect(shape(groups)).toEqual([["L3", 120, ["calls 30", "visit 90"]], ["Meetings", 30, ["calls 30"]], ["No category", 30, ["admin 30"]]]);
    expect(groups.reduce((sum, g) => sum + g.minutes, 0)).toBe(180);
  });
  it("groups by day with each line once, in full", () => {
    expect(shape(groupSheet(lines, "day", null))).toEqual([["2026-12-21", 60, ["calls 60"]], ["2026-12-22", 120, ["admin 30", "visit 90"]]]);
  });
  it("groups by tag", () => {
    expect(shape(groupSheet(lines, "tag", null))).toEqual([["donor-contact", 105, ["calls 60", "visit 45"]], ["stewardship", 45, ["visit 45"]], ["No tag", 30, ["admin 30"]]]);
  });
  it("reports only the one category it was narrowed to", () => {
    const focus = { kind: "category" as const, name: "L3" };
    expect(shape(groupSheet(lines, "category", focus))).toEqual([["L3", 120, ["calls 30", "visit 90"]]]);
    expect(shape(groupSheet(lines, "day", focus))).toEqual([["2026-12-21", 30, ["calls 30"]], ["2026-12-22", 90, ["visit 90"]]]);
    // By tag under a category focus: L3's share of each line, divided among the line's tags.
    expect(shape(groupSheet(lines, "tag", focus))).toEqual([["donor-contact", 75, ["calls 30", "visit 45"]], ["stewardship", 45, ["visit 45"]]]);
    expect(groupSheet(lines, "category", { kind: "category", name: "Meetings" }).map((g) => [g.label, g.minutes])).toEqual([["Meetings", 30]]);
  });
});

import { asksPurpose, labelsForArea } from "./labels";

describe("subcategories", () => {
  it("groups the timesheet by subcategory and can report on one alone", () => {
    const subs: Record<string, string[]> = { calls: ["Donor calls"], visit: ["Donor visit", "Major gifts"] };
    const blocks = [b("1", "calls", "2026-12-21", "09:00", "10:00"), b("2", "visit", "2026-12-22", "13:00", "14:30"), b("3", "admin", "2026-12-22", "08:00", "08:30")];
    const lines = sheetLines(commitments, blocks, "2026-12-20", "2026-12-26", names, () => [], new Date(), (x) => subs[x.id] ?? []);
    expect(lines.map((l) => l.subcategories)).toEqual([["Donor calls"], [], ["Donor visit", "Major gifts"]]);
    expect(groupSheet(lines, "subcategory", null).map((g) => [g.label, g.minutes])).toEqual([["Donor calls", 60], ["Donor visit", 45], ["Major gifts", 45], ["No subcategory", 30]]);
    const focus = { kind: "subcategory" as const, name: "Major gifts" };
    expect(groupSheet(lines, "subcategory", focus).map((g) => [g.label, g.minutes])).toEqual([["Major gifts", 45]]);
    expect(groupSheet(lines, "day", focus).map((g) => [g.label, g.minutes])).toEqual([["2026-12-22", 45]]);
  });
  it("drops a subcategory that belongs to another area", () => {
    const tags = [
      { id: "c", name: "Cat", color: "primary" as const, kind: "category" as const },
      { id: "w", name: "Major gifts", color: "violet" as const, kind: "subcategory" as const, area_id: "work" },
      { id: "p", name: "Garden", color: "violet" as const, kind: "subcategory" as const, area_id: "home" },
      { id: "any", name: "Anywhere", color: "violet" as const, kind: "subcategory" as const, area_id: null },
    ];
    expect(labelsForArea(tags, ["c", "w", "p", "any", "gone"], "work")).toEqual(["c", "w", "any", "gone"]);
    expect(labelsForArea(tags, ["c", "w", "p"], null)).toEqual(["c"]);
  });
});

describe("areas that don't ask for a purpose", () => {
  const area = (id: string, asks?: boolean) => ({ id, name: id, color: "primary" as const, sort_order: 0, asks_purpose: asks as boolean });
  it("asks everywhere except where it was turned off", () => {
    const areas = [area("work", true), area("personal", false), area("old copy")];
    expect(["work", "personal", "old copy", null].map((id) => asksPurpose(areas, id))).toEqual([true, false, true, true]);
  });
});
