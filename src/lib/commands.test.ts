// Path: src/lib/commands.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { matchCommands, splitDue } from "./commands";
import { HELP, HOW_TO, searchHelp } from "./help";

// Saturday, December 19, 2026
const ctx = { today: "2026-12-19", timerRunning: false, openTasks: [{ id: "t1", title: "Draft the appeal letter" }, { id: "t2", title: "Call the print shop" }] };
const first = (text: string, c = ctx) => matchCommands(text, c)[0];
const ids = (text: string, c = ctx) => matchCommands(text, c).map((x) => x.id);

describe("command bar", () => {
  it("reads a day off the end of a task", () => {
    expect(splitDue("call the print shop Friday", "2026-12-19")).toEqual({ title: "call the print shop", dueDate: "2026-12-25" });
    expect(splitDue("send letters by tomorrow", "2026-12-19")).toEqual({ title: "send letters", dueDate: "2026-12-20" });
    expect(splitDue("review budget on next Tuesday", "2026-12-19")).toEqual({ title: "review budget", dueDate: "2026-12-22" });
    expect(splitDue("pay invoice today", "2026-12-19").dueDate).toBe("2026-12-19");
    // A weekday named on that same weekday means next week, never today.
    expect(splitDue("plan saturday", "2026-12-19")).toEqual({ title: "plan", dueDate: "2026-12-26" });
    expect(splitDue("order the sun shades", "2026-12-19")).toEqual({ title: "order the sun shades", dueDate: null });
    expect(splitDue("Friday", "2026-12-19")).toEqual({ title: "Friday", dueDate: null });
  });

  it("adds tasks and opens panels", () => {
    expect(first("new task call the print shop Friday").action).toEqual({ type: "add_task", title: "Call the print shop", dueDate: "2026-12-25" });
    expect(first("remind me to thank the Rotary chair").action).toEqual({ type: "add_task", title: "Thank the Rotary chair", dueDate: null });
    expect(first("new task").action).toEqual({ type: "new_entry", kind: "task", title: "" });
    expect(first("new appointment lunch with Maria").action).toEqual({ type: "new_entry", kind: "appointment", title: "Lunch with Maria" });
    expect(first("add milestone").action).toMatchObject({ type: "new_entry", kind: "milestone" });
    expect(first("log time").action).toMatchObject({ type: "new_entry", kind: "log" });
    expect(first("new expense").action).toEqual({ type: "new_expense", mileage: false });
    expect(first("log mileage").action).toEqual({ type: "new_expense", mileage: true });
  });

  it("goes places", () => {
    expect(first("reports").action).toEqual({ type: "go", view: "reports" });
    expect(first("go to week").action).toEqual({ type: "go", view: "week" });
    expect(first("open the year plan").action).toEqual({ type: "go", view: "year" });
    expect(first("sett").action).toEqual({ type: "go", view: "settings" });
    expect(matchCommands("", ctx)).toHaveLength(13);
    expect(first("journal").action).toEqual({ type: "go", view: "journal" });
    expect(first("log a call").action).toEqual({ type: "go", view: "journal" });
    expect(first("case document").action).toEqual({ type: "go", view: "reference" });
  });

  it("handles the timer, search, themes, backup and print", () => {
    expect(ids("start timer")).toEqual(expect.arrayContaining(["timer-t1", "timer-t2"]));
    expect(first("start timer on appeal").action).toEqual({ type: "start_timer", commitmentId: "t1" });
    expect(ids("stop timer")).not.toContain("stop-timer");
    expect(first("stop timer", { ...ctx, timerRunning: true }).action).toEqual({ type: "stop_timer" });
    expect(first("find scholarship").action).toEqual({ type: "search", text: "scholarship" });
    expect(first("theme forest").action).toEqual({ type: "theme", theme: "forest" });
    expect(ids("theme").filter((id) => id.startsWith("theme-"))).toHaveLength(5);
    expect(first("theme high contrast").action).toEqual({ type: "theme", theme: "contrast" });
    expect(first("backup").action).toEqual({ type: "backup" });
    expect(first("print report").action).toEqual({ type: "print_report" });
    expect(ids("new task call the print shop Friday")).not.toContain("print");
  });

  it("answers questions from the help, and always offers Claude last", () => {
    const outlook = matchCommands("how do I send to Outlook", ctx);
    expect(outlook[0].action).toMatchObject({ type: "help", topic: "entry" });
    expect(outlook[outlook.length - 1].action).toEqual({ type: "claude", text: "how do I send to Outlook" });
    expect(first("help").action).toEqual({ type: "help", topic: "commands" });
    expect(ids("xyzzy plugh nothing here")).toEqual(["claude"]);
    expect(ids("zz")).toEqual([]);
  });
});

describe("help content", () => {
  it("has a complete topic for every key", () => {
    for (const [key, topic] of Object.entries(HELP)) {
      expect(topic.title, key).toBeTruthy();
      expect(topic.intro.length, key).toBeGreaterThan(20);
      expect(topic.sections.length, key).toBeGreaterThan(0);
      for (const s of topic.sections) expect(s.items.length, `${key}/${s.heading}`).toBeGreaterThan(0);
    }
    for (const h of HOW_TO) expect(HELP[h.topic], h.question).toBeDefined();
  });
  it("finds help by any meaningful word", () => {
    expect(searchHelp("mileage rate")[0].heading).toBe("How do I set the mileage rate?");
    expect(searchHelp("how do I stop repeating")[0].topic).toBe("entry");
    expect(searchHelp("restore").some((h) => h.topic === "settings")).toBe(true);
    expect(searchHelp("the of to")).toEqual([]);
    expect(searchHelp("qqqq")).toEqual([]);
  });
});
