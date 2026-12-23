// Path: src/lib/progress.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { addDays, combine } from "./dates";
import { clashes, currentBlocks, nextPlanned, upcomingItems } from "./ledger";
import { isCarriedOver, listReason, movementOf, progressOf, progressText, stepsOf, suggestions, todaysList } from "./progress";
import { Commitment, TaskCount, TaskStep, TimeBlock } from "./types";

const TODAY = "2026-12-22";
const at = (ago: number, time = "10:00") => combine(addDays(TODAY, -ago), time).toISOString();
const task = (over: Partial<Commitment> = {}): Commitment => ({
  id: "t", kind: "task", title: "T", area_id: null, person: null, location: null, notes: null, due_date: null, priority_flag: null,
  delegated_to: null, done: false, done_at: null, sent_to_outlook_at: null, created_at: at(30), updated_at: at(30), starred_on: null, count_target: null, ...over,
});
const step = (id: string, sort_order: number, done_at: string | null = null, commitment_id = "t"): TaskStep => ({ id, commitment_id, title: id, sort_order, done_at, created_at: at(20) });
const count = (id: string, amount: number, counted_at: string): TaskCount => ({ id, commitment_id: "t", amount, counted_at });
const time = (ago: number): TimeBlock => ({ id: `b${ago}`, commitment_id: "t", kind: "actual", starts_at: at(ago), ends_at: at(ago, "11:00") });

describe("how far along", () => {
  it("counts this task's steps, in their order", () => {
    const steps = [step("b", 1), step("a", 0, at(1)), step("x", 0, at(1), "other")];
    expect(stepsOf(steps, "t").map((s) => s.id)).toEqual(["a", "b"]);
    expect(progressText(progressOf(task(), steps, []))).toBe("1 of 2 steps");
  });
  it("adds up a count toward its number", () => {
    expect(progressText(progressOf(task({ count_target: 107 }), [], [count("1", 38, at(3)), count("2", 1, at(0))]))).toBe("39 of 107");
  });
  it("says nothing for a plain task", () => {
    expect(progressText(progressOf(task(), [], []))).toBe("");
  });
});

describe("is it moving", () => {
  it("marks each of the last 14 days, and finishing beats time alone", () => {
    const m = movementOf(task(), [step("a", 0, at(3)), step("b", 1)], [], [time(3), time(1), time(20)], TODAY);
    expect(m.days).toHaveLength(14);
    expect(m.days[13].day).toBe(TODAY);
    expect(m.days[10].mark).toBe("forward");
    expect(m.days[12].mark).toBe("time");
    expect(m.days.filter((d) => d.mark !== "none")).toHaveLength(2);
    expect(m.note).toBe("Moved 3 days ago");
  });
  it("flags at 7 days, not at 6", () => {
    expect(movementOf(task(), [step("a", 0, at(6))], [], [], TODAY).stalled).toBe(false);
    const seven = movementOf(task(), [step("a", 0, at(7))], [], [time(1)], TODAY);
    expect(seven).toMatchObject({ stalled: true, note: "No movement for 7 days" });
  });
  it("says when time went in and nothing was finished", () => {
    expect(movementOf(task(), [step("a", 0)], [], [time(2)], TODAY)).toMatchObject({ stalled: false, note: "Time recorded, nothing finished yet" });
    expect(movementOf(task(), [step("a", 0)], [], [time(9), time(1)], TODAY)).toMatchObject({ stalled: true, note: "No movement for 9 days" });
  });
  it("does not flag a task nobody has started, or one that is finished", () => {
    expect(movementOf(task(), [step("a", 0)], [], [], TODAY)).toMatchObject({ stalled: false, note: "Not started" });
    expect(movementOf(task({ done: true, done_at: at(10) }), [], [], [], TODAY)).toMatchObject({ stalled: false, note: "Finished" });
  });
  it("uses the local day late in the evening", () => {
    expect(movementOf(task(), [step("a", 0, at(0, "23:30"))], [], [], TODAY).note).toBe("Moved today");
  });
});

describe("today's list", () => {
  it("carries unfinished stars over and drops ones finished before today", () => {
    const list = todaysList([
      task({ id: "carried", starred_on: "2026-12-19" }),
      task({ id: "new", starred_on: TODAY, priority_flag: "executive_directive" }),
      task({ id: "doneToday", starred_on: TODAY, done: true, done_at: at(0) }),
      task({ id: "doneBefore", starred_on: "2026-12-20", done: true, done_at: at(1) }),
      task({ id: "plain" }),
    ], [], TODAY);
    expect(list.map((t) => t.id)).toEqual(["new", "carried", "doneToday"]);
    expect(list.map((t) => isCarriedOver(t, TODAY))).toEqual([false, true, false]);
  });
  it("offers ones due this week first, then by priority, and nothing already listed", () => {
    const list = suggestions([
      task({ id: "directive", priority_flag: "executive_directive" }),
      task({ id: "later", due_date: "2027-03-01" }),
      task({ id: "soon", due_date: "2026-12-28", priority_flag: "delegated" }),
      task({ id: "overdue", due_date: "2026-12-15", priority_flag: "strategic_investment" }),
      task({ id: "starred", starred_on: TODAY }),
    ], [], TODAY);
    expect(list.map((t) => t.id)).toEqual(["soon", "directive", "later"]);
  });
  it("adds a task on its due date and keeps it while overdue", () => {
    const ids = (due_date: string) => todaysList([task({ due_date })], [], TODAY).length;
    expect([ids("2026-12-23"), ids(TODAY), ids("2026-12-01")]).toEqual([0, 1, 1]);
    expect(todaysList([task({ due_date: TODAY, done: true, done_at: at(0) })], [], TODAY)).toHaveLength(1);
    expect(todaysList([task({ due_date: TODAY, done: true, done_at: at(1) })], [], TODAY)).toHaveLength(0);
  });
  it("adds a task on a day booked for it, and keeps it when the booking was missed", () => {
    const on = (...agos: number[]) => listReason(task(), agos.map((ago) => ({ ...time(ago), kind: "planned" as const })), TODAY);
    expect([on(0), on(2), on(-2), on(2, -2), on(2, 0)]).toEqual(["booked", "missed", null, null, "booked"]);
    expect(listReason(task(), [time(0)], TODAY)).toBeNull();
  });
});

describe("booked time", () => {
  const booked = (ago: number, over: Partial<TimeBlock> = {}): TimeBlock => ({ ...time(ago), id: `p${ago}`, kind: "planned", ...over });
  it("drops later bookings when the task is finished, and keeps earlier ones", () => {
    const done = task({ done: true, done_at: at(0, "08:00") });
    const kept = currentBlocks([done], [booked(1), booked(0), booked(-1), time(0)]);
    // Finished at 8, booked at 10 the same day: it still counts as done on today's list.
    expect(kept.map((b) => b.id)).toEqual(["p1", "p0", "b0"]);
    expect(todaysList([done], kept, TODAY)).toHaveLength(1);
    expect(currentBlocks([task()], [booked(-1)])).toHaveLength(1);
    expect(currentBlocks([{ ...done, kind: "appointment" }], [booked(-1)])).toHaveLength(1);
  });
  it("uses the next booking, else the latest", () => {
    const now = combine(TODAY, "09:00");
    expect(nextPlanned([booked(3), booked(-1), booked(-4)], "t", now)?.id).toBe("p-1");
    expect(nextPlanned([booked(3), booked(1)], "t", now)?.id).toBe("p1");
  });
  it("notices an overlap, but not one that only touches, or the task itself", () => {
    const span = (a: string, b: string) => ({ start: combine(TODAY, a), end: combine(TODAY, b) });
    const other = [task({ id: "o", kind: "appointment" })];
    const blocks = [booked(0, { commitment_id: "o" })];
    expect(clashes(other, blocks, span("10:30", "12:00"))).toHaveLength(1);
    expect(clashes(other, blocks, span("11:00", "12:00"))).toHaveLength(0);
    expect(clashes(other, blocks, span("10:30", "12:00"), "o")).toHaveLength(0);
  });
  it("lists a booking and a due date separately in what is coming up", () => {
    const items = upcomingItems([task({ due_date: addDays(TODAY, 5) })], [booked(-2)], TODAY);
    expect(items.map((i) => i.what)).toEqual(["booked", "task"]);
  });
});
