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
