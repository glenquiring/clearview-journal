// Path: src/lib/ledger.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { addDays, combine, dayDiff, fmtDuration, fmtElapsed, isoToLocalDate, localDateStr } from "./dates";
import { blockMinutes, buildAgenda, daysOverdue, openTasks, runningBlock, sumMinutes, upcomingMilestones } from "./ledger";
import { Commitment, TimeBlock } from "./types";

const DAY = "2026-12-17";
const at = (time: string, day = DAY) => combine(day, time).toISOString();

const commitment = (over: Partial<Commitment>): Commitment => ({
  id: "c1", kind: "task", title: "T", area_id: null, person: null, location: null, notes: null,
  due_date: null, priority_flag: null, delegated_to: null, done: false, done_at: null,
  sent_to_outlook_at: null, created_at: at("08:00"), updated_at: at("08:00"), ...over,
});
const block = (over: Partial<TimeBlock>): TimeBlock => ({
  id: "b1", commitment_id: "c1", kind: "actual", starts_at: at("09:00"), ends_at: at("10:15"), ...over,
});

describe("dates", () => {
  it("uses the local calendar day late in the evening", () => {
    expect(localDateStr(combine(DAY, "23:30"))).toBe(DAY);
    expect(isoToLocalDate(at("23:30"))).toBe(DAY);
  });
  it("adds days across a month and year end", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(dayDiff("2026-12-17", "2026-12-31")).toBe(14);
  });
  it("formats durations", () => {
    expect(fmtDuration(75)).toBe("1:15");
    expect(fmtElapsed(2527)).toBe("0:42:07");
  });
});

describe("ledger math", () => {
  it("derives minutes from a block", () => {
    expect(blockMinutes(block({}))).toBe(75);
  });
  it("measures a running block up to now", () => {
    const b = block({ ends_at: null });
    expect(blockMinutes(b, combine(DAY, "09:42"))).toBe(42);
    expect(runningBlock([b])).toBe(b);
  });
  it("sums several sessions", () => {
    const blocks = [block({}), block({ id: "b2", starts_at: at("13:00"), ends_at: at("13:30") })];
    expect(sumMinutes(blocks)).toBe(105);
  });
});

describe("agenda", () => {
  const appt = commitment({ id: "a", kind: "appointment", title: "Visit", done: true });
  const lunch = commitment({ id: "l", kind: "appointment", title: "Lunch" });
  const task = commitment({ id: "t", title: "Proof" });
  const blocks: TimeBlock[] = [
    block({ id: "1", commitment_id: "l", kind: "planned", starts_at: at("12:00"), ends_at: at("13:00") }),
    block({ id: "2", commitment_id: "a", kind: "planned", starts_at: at("09:00"), ends_at: at("10:00") }),
    block({ id: "3", commitment_id: "a", kind: "actual", starts_at: at("09:00"), ends_at: at("10:15") }),
    block({ id: "4", commitment_id: "t", kind: "actual", starts_at: at("10:05"), ends_at: null }),
    block({ id: "5", commitment_id: "l", kind: "planned", starts_at: at("12:00", "2026-12-18"), ends_at: at("13:00", "2026-12-18") }),
  ];
  const rows = buildAgenda([appt, lunch, task], blocks, DAY, combine(DAY, "10:47"));

  it("lists the day in time order", () => {
    expect(rows.map((r) => r.commitment.title)).toEqual(["Visit", "Proof", "Lunch"]);
  });
  it("shows plan beside actual", () => {
    expect(rows[0]).toMatchObject({ status: "done", plannedMinutes: 60, actualMinutes: 75 });
  });
  it("marks the running timer and the untouched plan", () => {
    expect(rows[1]).toMatchObject({ status: "running", actualMinutes: 42 });
    expect(rows[2]).toMatchObject({ status: "planned", plannedMinutes: 60, actualMinutes: 0 });
  });
});

describe("tasks and milestones", () => {
  it("orders by priority flag, then due date", () => {
    const tasks = [
      commitment({ id: "1", title: "plain" }),
      commitment({ id: "2", title: "deadline", priority_flag: "hard_deadline", due_date: "2026-12-18" }),
      commitment({ id: "3", title: "directive", priority_flag: "executive_directive" }),
      commitment({ id: "4", title: "done", done: true }),
    ];
    expect(openTasks(tasks).map((t) => t.title)).toEqual(["directive", "deadline", "plain"]);
  });
  it("counts days overdue", () => {
    expect(daysOverdue(commitment({ due_date: "2026-12-15" }), DAY)).toBe(2);
    expect(daysOverdue(commitment({ due_date: "2026-12-18" }), DAY)).toBe(0);
  });
  it("finds the next milestone", () => {
    const ms = [
      commitment({ id: "m1", kind: "milestone", title: "Past", due_date: "2026-12-01" }),
      commitment({ id: "m2", kind: "milestone", title: "Year end", due_date: "2026-12-31" }),
    ];
    expect(upcomingMilestones(ms, DAY).map((m) => m.title)).toEqual(["Year end"]);
  });
});

import { groupByMonth, howFarOff, upcomingAppointments } from "./ledger";

describe("upcoming appointments", () => {
  const appt = (id: string, over: Partial<Commitment> = {}) => commitment({ id, kind: "appointment", title: id, ...over });
  const planned = (id: string, commitment_id: string, day: string, time = "10:00") =>
    block({ id, commitment_id, kind: "planned", starts_at: at(time, day), ends_at: at("11:00", day) });

  it("lists every appointment still ahead, soonest first, however far off", () => {
    const commitments = [appt("dentist"), appt("lunch"), appt("past"), commitment({ id: "task", kind: "task" })];
    const blocks = [
      planned("b1", "dentist", "2027-06-22"),
      planned("b2", "lunch", "2026-12-18", "12:00"),
      planned("b3", "past", "2026-12-10"),
      planned("b4", "task", "2026-12-19"),
      block({ id: "b5", commitment_id: "lunch", kind: "actual", starts_at: at("12:00", "2026-12-20") }),
    ];
    const rows = upcomingAppointments(commitments, blocks, DAY);
    expect(rows.map((r) => r.commitment.id)).toEqual(["lunch", "dentist"]);
    expect(rows[1].day).toBe("2027-06-22");
    expect(rows.every((r) => !r.repeats)).toBe(true);
  });

  it("includes today, and orders two on one day by time", () => {
    const rows = upcomingAppointments([appt("a"), appt("b")], [planned("b1", "a", DAY, "15:00"), planned("b2", "b", DAY, "09:00")], DAY);
    expect(rows.map((r) => r.commitment.id)).toEqual(["b", "a"]);
  });

  it("shows a repeating appointment once, at its next occurrence", () => {
    const commitments = [
      appt("w1", { repeat_id: "r", repeat_on: "2026-12-18" }),
      appt("w2", { repeat_id: "r", repeat_on: "2026-12-25" }),
      appt("w3", { repeat_id: "r", repeat_on: "2027-01-01" }),
      appt("one-off"),
    ];
    const blocks = [planned("b1", "w1", "2026-12-18"), planned("b2", "w2", "2026-12-25"), planned("b3", "w3", "2027-01-01"), planned("b4", "one-off", "2026-12-28")];
    const rows = upcomingAppointments(commitments, blocks, DAY);
    expect(rows.map((r) => r.commitment.id)).toEqual(["w1", "one-off"]);
    expect(rows[0].repeats).toBe(true);
    // Once the first has passed, the next takes its place.
    expect(upcomingAppointments(commitments, blocks, "2026-12-19").map((r) => r.commitment.id)).toEqual(["w2", "one-off"]);
  });

  it("groups by month in order", () => {
    const rows = upcomingAppointments(
      [appt("a"), appt("b"), appt("c")],
      [planned("b1", "a", "2026-12-18"), planned("b2", "b", "2026-12-30"), planned("b3", "c", "2027-06-22")],
      DAY,
    );
    expect(groupByMonth(rows).map((g) => [g.key, g.rows.length])).toEqual([["2026-12", 2], ["2027-06", 1]]);
  });

  it("says how far off a day is in the plainest unit", () => {
    expect(howFarOff(DAY, DAY)).toBe("today");
    expect(howFarOff("2026-12-18", DAY)).toBe("tomorrow");
    expect(howFarOff("2026-12-27", DAY)).toBe("in 10 days");
    expect(howFarOff("2027-01-14", DAY)).toBe("in 4 weeks");
    expect(howFarOff("2027-06-22", DAY)).toBe("in 6 months");
  });
});

import { byMonth, upcomingItems } from "./ledger";
import { sameDayAhead } from "./dates";

describe("everything dated ahead", () => {
  it("merges appointments, milestones and dated tasks in order, untimed first within a day", () => {
    const commitments = [
      commitment({ id: "appt", kind: "appointment", title: "Doctor" }),
      commitment({ id: "ride", kind: "task", title: "Bike ride", due_date: "2027-06-12" }),
      commitment({ id: "gala", kind: "milestone", title: "Gala", due_date: "2027-06-28" }),
      commitment({ id: "old", kind: "task", title: "Overdue", due_date: "2026-12-01" }),
      commitment({ id: "done", kind: "task", title: "Done", due_date: "2027-01-05", done: true }),
      commitment({ id: "undated", kind: "task", title: "Someday" }),
      commitment({ id: "r1", kind: "task", title: "Weekly", due_date: "2026-12-18", repeat_id: "r", repeat_on: "2026-12-18" }),
      commitment({ id: "r2", kind: "task", title: "Weekly", due_date: "2026-12-25", repeat_id: "r", repeat_on: "2026-12-25" }),
    ];
    const blocks = [block({ id: "b", commitment_id: "appt", kind: "planned", starts_at: at("08:00", "2027-06-28"), ends_at: at("09:00", "2027-06-28") })];
    const items = upcomingItems(commitments, blocks, DAY);
    expect(items.map((i) => `${i.commitment.id}:${i.what}`)).toEqual(["r1:task", "ride:task", "gala:milestone", "appt:appointment"]);
    expect(items[0].repeats).toBe(true);
    expect(items[3].startsAt).not.toBeNull();
    expect(byMonth(items).map((g) => [g.key, g.rows.length])).toEqual([["2026-12", 1], ["2027-06", 3]]);
  });

  it("leaves out an appointment whose date has passed, which is how a wrong year hides one", () => {
    const commitments = [commitment({ id: "appt", kind: "appointment", title: "Doctor" })];
    const blocks = [block({ id: "b", commitment_id: "appt", kind: "planned", starts_at: at("08:00", "2026-06-28"), ends_at: at("09:00", "2026-06-28") })];
    expect(upcomingItems(commitments, blocks, "2026-12-22")).toEqual([]);
  });
});

describe("catching a date saved with the wrong year", () => {
  it("offers the next time that day comes round", () => {
    expect(sameDayAhead("2026-06-28", "2026-12-22")).toBe("2027-06-28");
    expect(sameDayAhead("2026-01-12", "2026-12-22")).toBe("2027-01-12");
    expect(sameDayAhead("2026-12-21", "2026-12-22")).toBe("2027-12-21");
    expect(sameDayAhead("2025-12-30", "2026-12-22")).toBe("2026-12-30");
  });
  it("says nothing about today or a future date", () => {
    expect(sameDayAhead("2026-12-22", "2026-12-22")).toBeNull();
    expect(sameDayAhead("2027-06-28", "2026-12-22")).toBeNull();
    expect(sameDayAhead("", "2026-12-22")).toBeNull();
  });
  it("skips to the next leap year for February 29", () => {
    expect(sameDayAhead("2024-02-29", "2026-12-22")).toBe("2028-02-29");
  });
});

import { allDayOn, isAllDay } from "./ledger";
import { toIcs, toOutlookEvent } from "./outlook";

describe("all-day appointments", () => {
  const conf = commitment({ id: "conf", kind: "appointment", title: "Conference", due_date: "2027-03-10" });
  const call = commitment({ id: "call", kind: "appointment", title: "Call" });
  const callTime = block({ id: "b", commitment_id: "call", kind: "planned", starts_at: at("08:00", "2027-03-10"), ends_at: at("09:00", "2027-03-10") });

  it("belongs to its day, adds no planned time, and is ahead of timed ones", () => {
    expect(allDayOn([conf, call], [callTime], "2027-03-10")).toEqual([conf]);
    expect(allDayOn([conf], [], "2027-03-11")).toEqual([]);
    expect(buildAgenda([conf, call], [callTime], "2027-03-10").map((r) => r.commitment.id)).toEqual(["call"]);
    const rows = upcomingItems([call, conf], [callTime], DAY);
    expect(rows.map((r) => [r.commitment.id, r.what, r.startsAt === null])).toEqual([["conf", "appointment", true], ["call", "appointment", false]]);
  });
  it("stops being all-day once it has a planned time, and stays all-day when time is recorded", () => {
    expect(isAllDay(conf, [{ ...callTime, commitment_id: "conf" }])).toBe(false);
    expect(isAllDay(conf, [{ ...callTime, commitment_id: "conf", kind: "actual" }])).toBe(true);
  });
  it("lists a repeating one once, and goes to Outlook as an all-day event", () => {
    const r = ["2027-01-05", "2027-02-05"].map((d) => commitment({ id: d, kind: "appointment", due_date: d, repeat_id: "r", repeat_on: d }));
    expect(upcomingAppointments(r, [], DAY).map((x) => x.day)).toEqual(["2027-01-05"]);
    const ics = toIcs(toOutlookEvent(conf, undefined)!);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270310");
    expect(ics).toContain("DTEND;VALUE=DATE:20270311");
  });
});
