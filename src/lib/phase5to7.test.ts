// Path: src/lib/phase5to7.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { combine } from "./dates";
import { parseIcs } from "./icsImport";
import { withoutFutureRepeats } from "./ledger";
import { horizonDays, occurrences, repeatLabel } from "./repeats";
import { expensesInRange, presetRange, share, taskReport, timeReport } from "./reports";
import { Commitment, ExpenseLine, TimeBlock } from "./types";

const at = (day: string, time: string) => combine(day, time).toISOString();
const commitment = (over: Partial<Commitment>): Commitment => ({
  id: "c1", kind: "task", title: "T", area_id: null, person: null, location: null, notes: null,
  due_date: null, priority_flag: null, delegated_to: null, done: false, done_at: null,
  sent_to_outlook_at: null, created_at: at("2026-12-01", "08:00"), updated_at: at("2026-12-01", "08:00"), ...over,
});
const block = (over: Partial<TimeBlock>): TimeBlock => ({
  id: "b1", commitment_id: "c1", kind: "actual", starts_at: at("2026-12-17", "09:00"), ends_at: at("2026-12-17", "10:00"), ...over,
});

describe("report date ranges", () => {
  it("covers each preset", () => {
    expect(presetRange("today", "2026-12-17")).toEqual({ from: "2026-12-17", to: "2026-12-17" });
    expect(presetRange("this_week", "2026-12-17")).toEqual({ from: "2026-12-13", to: "2026-12-19" });
    expect(presetRange("this_month", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(presetRange("last_month", "2027-01-05")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(presetRange("this_year", "2026-12-17")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(presetRange("fiscal_year", "2026-12-17")).toEqual({ from: "2026-07-01", to: "2027-06-30" });
    expect(presetRange("fiscal_year", "2027-06-30")).toEqual({ from: "2026-07-01", to: "2027-06-30" });
    expect(presetRange("fiscal_year", "2027-07-01")).toEqual({ from: "2027-07-01", to: "2028-06-30" });
  });
});

describe("time report", () => {
  const items = [
    commitment({ id: "v", kind: "appointment", title: "Visit", area_id: "work", person: "Prospect" }),
    commitment({ id: "p", title: "Proof", area_id: "work" }),
    commitment({ id: "h", title: "Errand", area_id: "home" }),
  ];
  const blocks = [
    block({ id: "1", commitment_id: "v", kind: "planned" }),
    block({ id: "2", commitment_id: "v", ends_at: at("2026-12-17", "10:15") }),
    block({ id: "3", commitment_id: "p", starts_at: at("2026-12-17", "11:00"), ends_at: at("2026-12-17", "11:30") }),
    block({ id: "4", commitment_id: "p", starts_at: at("2026-12-18", "09:00"), ends_at: at("2026-12-18", "09:30") }),
    block({ id: "5", commitment_id: "h", starts_at: at("2026-12-17", "17:30"), ends_at: at("2026-12-17", "18:00") }),
    block({ id: "6", commitment_id: "v", starts_at: at("2026-11-30", "09:00"), ends_at: at("2026-11-30", "12:00") }),
  ];
  const names: Record<string, string> = { work: "Work", home: "Home" };
  const tags: Record<string, string[]> = { v: ["Major gifts", "Board"], p: [] };
  const lookups = {
    areaName: (c: Commitment) => (c.area_id ? names[c.area_id] : ""),
    tagNames: (c: Commitment) => tags[c.id] ?? [],
    hasTag: (c: Commitment, tagId: string) => (tags[c.id] ?? []).includes(tagId),
  };
  const range = { from: "2026-12-01", to: "2026-12-31" };

  it("adds up planned and actual inside the range only", () => {
    const r = timeReport(items, blocks, range, { areaId: "", tagId: "" }, lookups);
    expect([r.plannedMinutes, r.actualMinutes]).toEqual([60, 165]);
    expect(r.byArea).toEqual([
      { label: "Work", plannedMinutes: 60, actualMinutes: 135 },
      { label: "Home", plannedMinutes: 0, actualMinutes: 30 },
    ]);
    expect(r.byPerson).toEqual([{ label: "Prospect", plannedMinutes: 60, actualMinutes: 75 }]);
  });
  it("counts a commitment under each of its tags, and untagged time under No tag", () => {
    const r = timeReport(items, blocks, range, { areaId: "", tagId: "" }, lookups);
    expect(r.byTag.map((t) => [t.label, t.actualMinutes])).toEqual([["No tag", 90], ["Board", 75], ["Major gifts", 75]]);
  });
  it("lists one entry per commitment per day and applies filters", () => {
    const all = timeReport(items, blocks, range, { areaId: "", tagId: "" }, lookups);
    expect(all.entries.map((e) => [e.day, e.title, e.actualMinutes])).toEqual([
      ["2026-12-17", "Errand", 30], ["2026-12-17", "Proof", 30], ["2026-12-17", "Visit", 75], ["2026-12-18", "Proof", 30],
    ]);
    expect(timeReport(items, blocks, range, { areaId: "home", tagId: "" }, lookups).actualMinutes).toBe(30);
    expect(timeReport(items, blocks, range, { areaId: "", tagId: "Board" }, lookups).actualMinutes).toBe(75);
  });
  it("counts tasks", () => {
    const tasks = [
      commitment({ id: "a", done: true, done_at: at("2026-12-10", "12:00") }),
      commitment({ id: "b", due_date: "2026-12-15" }),
      commitment({ id: "c", created_at: at("2026-11-01", "08:00"), done: true, done_at: at("2026-12-05", "12:00") }),
      commitment({ id: "d", kind: "appointment" }),
    ];
    expect(taskReport(tasks, range, { areaId: "", tagId: "" }, lookups, "2026-12-17")).toEqual({
      created: 2, completed: 2, completionRate: 0.5, openNow: 1, overdueNow: 1,
    });
    expect(taskReport([], range, { areaId: "", tagId: "" }, lookups, "2026-12-17").completionRate).toBeNull();
  });
  it("filters expenses by date and area, and caps a bar at 100", () => {
    const line = (over: Partial<ExpenseLine>) => ({ spent_on: "2026-12-17", area_id: "work", total_cents: 100, ...over }) as ExpenseLine;
    const lines = [line({}), line({ spent_on: "2026-11-30" }), line({ area_id: "home" })];
    expect(expensesInRange(lines, range, { areaId: "", tagId: "" })).toHaveLength(2);
    expect(expensesInRange(lines, range, { areaId: "work", tagId: "" })).toHaveLength(1);
    expect([share(1, 3), share(5, 4), share(1, 0)]).toEqual([33, 100, 0]);
  });
});

describe("repeating entries", () => {
  const rule = (over: object) => ({ frequency: "weekly" as const, every: 1, starts_on: "2026-12-21", ends_on: null, ...over });
  it("repeats weekly and every two weeks from the start date", () => {
    expect(occurrences(rule({}), "2026-12-01", "2027-01-11")).toEqual(["2026-12-21", "2026-12-28", "2027-01-04", "2027-01-11"]);
    expect(occurrences(rule({ every: 2 }), "2026-12-29", "2027-02-01")).toEqual(["2027-01-04", "2027-01-18", "2027-02-01"]);
  });
  it("skips weekends for weekdays", () => {
    expect(occurrences(rule({ frequency: "weekdays", starts_on: "2026-12-17" }), "2026-12-17", "2026-12-22")).toEqual([
      "2026-12-17", "2026-12-18", "2026-12-21", "2026-12-22",
    ]);
  });
  it("keeps the day of month, falling back to the month's last day", () => {
    expect(occurrences(rule({ frequency: "monthly", starts_on: "2027-01-31" }), "2027-01-01", "2027-04-30")).toEqual([
      "2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30",
    ]);
    expect(occurrences(rule({ frequency: "monthly", every: 3, starts_on: "2026-07-15" }), "2026-07-01", "2027-06-30")).toEqual([
      "2026-07-15", "2026-10-15", "2027-01-15", "2027-04-15",
    ]);
  });
  it("repeats yearly, including a leap day", () => {
    expect(occurrences(rule({ frequency: "yearly", starts_on: "2028-02-29" }), "2028-01-01", "2030-12-31")).toEqual([
      "2028-02-29", "2029-02-28", "2030-02-28",
    ]);
  });
  it("stops at the end date and returns nothing outside the window", () => {
    expect(occurrences(rule({ ends_on: "2026-12-28" }), "2026-12-01", "2027-03-01")).toEqual(["2026-12-21", "2026-12-28"]);
    expect(occurrences(rule({}), "2026-12-01", "2026-12-20")).toEqual([]);
    expect(occurrences(rule({ frequency: "daily", every: 1 }), "2026-12-23", "2026-12-24")).toEqual(["2026-12-23", "2026-12-24"]);
  });
  it("shows a repeating task only when due, or the next one when none is", () => {
    const t = (id: string, repeat_on: string | null, over: object = {}) => commitment({ id, repeat_id: repeat_on ? "r1" : null, repeat_on, ...over });
    const future = [t("plain", null), t("w1", "2026-12-21"), t("w2", "2026-12-28"), t("w3", "2027-01-04")];
    expect(withoutFutureRepeats(future, "2026-12-17").map((x) => x.id)).toEqual(["plain", "w1"]);
    expect(withoutFutureRepeats(future, "2026-12-29").map((x) => x.id)).toEqual(["plain", "w1", "w2"]);
    const caughtUp = [t("w1", "2026-12-21", { done: true }), t("w2", "2026-12-28"), t("w3", "2027-01-04")];
    expect(withoutFutureRepeats(caughtUp, "2026-12-22").map((x) => x.id)).toEqual(["w1", "w2"]);
  });
  it("labels rules and looks further ahead for rarer ones", () => {
    expect(repeatLabel({ frequency: "weekly", every: 2 })).toBe("Every 2 weeks");
    expect(horizonDays("yearly")).toBeGreaterThan(horizonDays("weekly"));
  });
});

describe("calendar file import", () => {
  const file = [
    "BEGIN:VCALENDAR", "VERSION:2.0",
    "BEGIN:VEVENT", "UID:abc-1", "SUMMARY:Board finance committee",
    "DTSTART;TZID=\"Pacific Standard Time\":20261221T140000", "DTEND;TZID=\"Pacific Standard Time\":20261221T153000",
    "LOCATION:Foundation office\\, Room 2", "DESCRIPTION:Bring packet\\nAsk about",
    "  spring", "BEGIN:VALARM", "TRIGGER:-PT15M", "DESCRIPTION:Reminder", "END:VALARM", "END:VEVENT",
    "BEGIN:VEVENT", "UID:abc-2", "SUMMARY:Year-end giving closes", "DTSTART;VALUE=DATE:20261231", "DTEND;VALUE=DATE:20270101", "END:VEVENT",
    "BEGIN:VEVENT", "UID:abc-3", "SUMMARY:Conference", "DTSTART;VALUE=DATE:20270310", "DTEND;VALUE=DATE:20270313", "END:VEVENT",
    "BEGIN:VEVENT", "UID:abc-4", "SUMMARY:Staff meeting", "DTSTART:20261222T170000Z", "DTEND:20261222T180000Z", "RRULE:FREQ=WEEKLY", "END:VEVENT",
    "BEGIN:VEVENT", "UID:abc-5", "SUMMARY:Cancelled thing", "STATUS:CANCELLED", "DTSTART:20261222T170000Z", "END:VEVENT",
    "BEGIN:VEVENT", "UID:abc-6", "SUMMARY:No start", "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const events = parseIcs(file);

  it("reads usable events in date order and skips cancelled or undated ones", () => {
    expect(events.map((e) => e.uid)).toEqual(["abc-1", "abc-4", "abc-2", "abc-3"]);
  });
  it("reads a timed event as local clock time, with unfolded and unescaped text", () => {
    const e = events[0];
    expect(e.allDay).toBe(false);
    expect(e.start?.toISOString()).toBe(combine("2026-12-21", "14:00").toISOString());
    expect(e.end?.toISOString()).toBe(combine("2026-12-21", "15:30").toISOString());
    expect(e.location).toBe("Foundation office, Room 2");
    expect(e.description).toBe("Bring packet\nAsk about spring");
  });
  it("reads all-day events, one day and several", () => {
    expect(events[2]).toMatchObject({ allDay: true, day: "2026-12-31", lastDay: null });
    expect(events[3]).toMatchObject({ allDay: true, day: "2027-03-10", lastDay: "2027-03-12" });
  });
  it("reads UTC times and flags repeating events", () => {
    expect(events[1].start?.toISOString()).toBe("2026-12-22T17:00:00.000Z");
    expect(events[1].repeats).toBe(true);
  });
});

import { toIcsMany, toOutlookEvent } from "./outlook";

describe("sending many entries to Outlook", () => {
  it("writes one calendar with every event, readable back with the same times", () => {
    const base = { area_id: null, person: null, location: null, notes: null, priority_flag: null, delegated_to: null, done: false, done_at: null, sent_to_outlook_at: null, created_at: "", updated_at: "" };
    const visit = { ...base, id: "v1", kind: "appointment" as const, title: "Visit; with, punctuation", due_date: null, location: "Santa Maria" };
    const gala = { ...base, id: "m1", kind: "milestone" as const, title: "Gala", due_date: "2026-12-31" };
    const start = new Date(2026, 11, 22, 14, 0);
    const end = new Date(2026, 11, 22, 15, 30);
    const events = [toOutlookEvent(visit, { id: "b", commitment_id: "v1", kind: "planned", starts_at: start.toISOString(), ends_at: end.toISOString() }), toOutlookEvent(gala, undefined)].filter((e) => e !== null);
    const text = toIcsMany(events);
    expect(text.match(/BEGIN:VCALENDAR/g)).toHaveLength(1);
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(text).toContain("UID:v1@clearview-journal");
    const back = parseIcs(text);
    expect(back.map((e) => [e.title, e.allDay, e.day])).toEqual([["Visit; with, punctuation", false, "2026-12-22"], ["Gala", true, "2026-12-31"]]);
    expect(back[0].start?.getTime()).toBe(start.getTime());
    expect(back[0].end?.getTime()).toBe(end.getTime());
    expect(back[0].location).toBe("Santa Maria");
    expect(toIcsMany([])).toContain("END:VCALENDAR");
  });
});
