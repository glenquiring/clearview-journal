// Path: src/lib/capture.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { captureProblem, normalizeItems, normalizeReceipt, normalizeVisitNotes, validDay, validTime } from "./capture";

const ctx = {
  areas: [{ id: "a-work", name: "Work", color: "primary" as const, sort_order: 0, asks_purpose: true }, { id: "a-plan", name: "Development Plan", color: "accent" as const, sort_order: 1, asks_purpose: true }],
  categories: [{ id: "c-meals", name: "Meals", sort_order: 0 }, { id: "c-miles", name: "Mileage", sort_order: 1 }],
};

describe("checking what Claude returns", () => {
  it("accepts only real dates and times", () => {
    expect(validDay("2026-12-18")).toBe("2026-12-18");
    expect([validDay("2026-02-30"), validDay("12/18/2026"), validDay(null)]).toEqual([null, null, null]);
    expect([validTime("9:05"), validTime("12:00"), validTime("24:00"), validTime("noon")]).toEqual(["09:05", "12:00", null, null]);
  });

  it("builds appointments, tasks, milestones and expenses", () => {
    const out = normalizeItems(
      {
        items: [
          { kind: "appointment", title: "Lunch with sponsor contact", date: "2026-12-18", start_time: "12:00", end_time: null, area: "development plan", location: "Orcutt" },
          { kind: "task", title: "Send acknowledgment letters", date: "2026-12-18", priority: "hard_deadline", area: "Work" },
          { kind: "milestone", title: "Year-end giving closes", date: "2026-12-31" },
          { kind: "expense", title: "Cafe Luna", amount: 42.5, category: "meals", date: "2026-12-17" },
          { kind: "mileage", title: "Santa Maria round trip", miles: 24.04 },
        ],
      },
      ctx,
    );
    expect(out[0]).toMatchObject({ type: "commitment", kind: "appointment", start: "12:00", end: "13:00", areaId: "a-plan", location: "Orcutt" });
    expect(out[1]).toMatchObject({ kind: "task", day: "2026-12-18", flag: "hard_deadline", areaId: "a-work" });
    expect(out[2]).toMatchObject({ kind: "milestone", day: "2026-12-31" });
    expect(out[3]).toMatchObject({ type: "expense", payee: "Cafe Luna", amountCents: 4250, categoryId: "c-meals", miles: null });
    expect(out[4]).toMatchObject({ type: "expense", miles: 24, amountCents: null, categoryId: "c-miles" });
  });

  it("downgrades what can't stand and drops what is unusable", () => {
    const out = normalizeItems(
      {
        items: [
          { kind: "appointment", title: "Call the prospect", date: "2026-12-21" },
          { kind: "milestone", title: "Some deadline" },
          { kind: "task", title: "Undated deadline", priority: "hard_deadline" },
          { kind: "task", title: "Odd flag", priority: "urgent!!", area: "Nowhere", date: "soon" },
          { kind: "expense", title: "No amount" },
          { kind: "expense", title: "Negative", amount: -5 },
          { kind: "task", title: "   " },
          "not an object",
          null,
        ],
      },
      ctx,
    );
    expect(out.map((p) => (p.type === "commitment" ? [p.kind, p.title, p.day, p.flag, p.areaId] : p.payee))).toEqual([
      ["task", "Call the prospect", "2026-12-21", null, null],
      ["task", "Some deadline", null, null, null],
      ["task", "Undated deadline", null, null, null],
      ["task", "Odd flag", null, null, null],
    ]);
    expect(normalizeItems({ items: "nope" }, ctx)).toEqual([]);
    expect(normalizeItems(null, ctx)).toEqual([]);
  });

  it("keeps an end time only when it follows the start", () => {
    const [p] = normalizeItems({ items: [{ kind: "appointment", title: "X", date: "2026-12-18", start_time: "23:30", end_time: "09:00" }] }, ctx);
    expect(p).toMatchObject({ start: "23:30", end: "23:59" });
  });

  it("reads visit notes and a paper receipt", () => {
    expect(normalizeVisitNotes({ summary: " Warm first visit. ", next_steps: [{ title: "Send overview", due_date: "2026-12-22" }, { title: "" }, { title: "Invite to tour", due_date: "spring" }] })).toEqual({
      summary: "Warm first visit.",
      nextSteps: [{ title: "Send overview", dueDate: "2026-12-22" }, { title: "Invite to tour", dueDate: null }],
    });
    expect(normalizeVisitNotes({ summary: "" })).toBeNull();
    expect(normalizeReceipt({ payee: "Cafe Luna", date: "2026-12-17", amount: 11.4, category: "Meals" }, ctx.categories)).toEqual({
      payee: "Cafe Luna", day: "2026-12-17", amountCents: 1140, categoryId: "c-meals",
    });
    expect(normalizeReceipt({ payee: null, date: null, amount: null, category: null }, ctx.categories)).toBeNull();
  });

  it("explains failures in plain words", () => {
    expect(captureProblem("not_configured")).toContain("isn't set up yet");
    expect(captureProblem("not_found")).toContain("isn't set up yet");
    expect(captureProblem("")).toContain("didn't respond");
  });
});
