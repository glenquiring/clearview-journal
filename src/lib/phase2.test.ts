// Path: src/lib/phase2.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { combine, weekStart } from "./dates";
import { dueOn, minutesOnDay, planMonths, planYearOf, searchCommitments, tagUsage, tasksByTier } from "./ledger";
import { icsFileName, toIcs, toOutlookEvent, toOutlookWebUrl, toPlainText } from "./outlook";
import { Commitment, TimeBlock } from "./types";

const DAY = "2026-12-17";
const at = (time: string, day = DAY) => combine(day, time).toISOString();
const commitment = (over: Partial<Commitment>): Commitment => ({
  id: "c1", kind: "task", title: "T", area_id: null, person: null, location: null, notes: null,
  due_date: null, priority_flag: null, delegated_to: null, done: false, done_at: null,
  sent_to_outlook_at: null, created_at: at("08:00"), updated_at: at("08:00"), ...over,
});
const block = (over: Partial<TimeBlock>): TimeBlock => ({
  id: "b1", commitment_id: "c1", kind: "planned", starts_at: at("09:00"), ends_at: at("10:00"), ...over,
});

describe("week and year plan", () => {
  it("starts the week on Sunday", () => {
    expect(weekStart("2026-12-17")).toBe("2026-12-13");
    expect(weekStart("2026-12-13")).toBe("2026-12-13");
    expect(weekStart("2027-01-01")).toBe("2026-12-27");
  });
  it("totals planned and actual minutes for a day", () => {
    const blocks = [block({}), block({ id: "b2", kind: "actual", ends_at: at("10:15") }), block({ id: "b3", starts_at: at("09:00", "2026-12-18"), ends_at: at("09:30", "2026-12-18") })];
    expect(minutesOnDay(blocks, DAY, "planned")).toBe(60);
    expect(minutesOnDay(blocks, DAY, "actual")).toBe(75);
  });
  it("puts July through June in one fiscal year", () => {
    expect(planYearOf("2026-12-17", "fiscal")).toBe(2026);
    expect(planYearOf("2027-06-30", "fiscal")).toBe(2026);
    expect(planYearOf("2027-07-01", "fiscal")).toBe(2027);
    expect(planYearOf("2027-06-30", "calendar")).toBe(2027);
    const months = planMonths(2026, "fiscal");
    expect(months[0]).toEqual({ year: 2026, month: 6 });
    expect(months[11]).toEqual({ year: 2027, month: 5 });
    expect(planMonths(2026, "calendar")[11]).toEqual({ year: 2026, month: 11 });
  });
  it("lists milestones and dated tasks on their day", () => {
    const items = [
      commitment({ id: "m", kind: "milestone", title: "Year end", due_date: DAY }),
      commitment({ id: "t", title: "Letters", due_date: DAY }),
      commitment({ id: "x", title: "Other day", due_date: "2026-12-18" }),
    ];
    expect(dueOn(items, DAY).map((c) => c.title)).toEqual(["Year end", "Letters"]);
  });
});

describe("tasks and tags", () => {
  it("groups tasks by priority tier, unflagged with Annual plan", () => {
    const groups = tasksByTier([
      commitment({ id: "1", title: "plain" }),
      commitment({ id: "2", title: "annual", priority_flag: "annual_plan" }),
      commitment({ id: "3", title: "directive", priority_flag: "executive_directive" }),
    ]);
    expect(groups.map((g) => [g.flag, g.tasks.length])).toEqual([["executive_directive", 1], ["annual_plan", 2]]);
  });
  it("counts tag use", () => {
    expect(tagUsage([{ tag_id: "a" }, { tag_id: "a" }, { tag_id: "b" }]).get("a")).toBe(2);
  });
});

describe("search", () => {
  const items = [
    commitment({ id: "1", kind: "appointment", title: "Donor visit", person: "Scholarship prospect", location: "Santa Maria" }),
    commitment({ id: "2", title: "Send letters", notes: "acknowledgment batch", done: true }),
    commitment({ id: "3", title: "Board packet", area_id: "work" }),
  ];
  const blocks = [block({ commitment_id: "1" })];
  const links = [{ commitment_id: "3", tag_id: "t1" }];
  const names = new Map([["t1", "Board"]]);
  const base = { text: "", kind: "" as const, areaId: "", tagId: "", status: "all" as const };
  const find = (over: object) => searchCommitments(items, blocks, links, names, { ...base, ...over }).map((c) => c.id);

  it("matches every word across title, person, place and notes", () => {
    expect(find({ text: "santa visit" })).toEqual(["1"]);
    expect(find({ text: "ACKNOWLEDGMENT" })).toEqual(["2"]);
    expect(find({ text: "visit letters" })).toEqual([]);
  });
  it("matches tag names and filters by tag, kind, area and status", () => {
    expect(find({ text: "board" })).toEqual(["3"]);
    expect(find({ tagId: "t1" })).toEqual(["3"]);
    expect(find({ kind: "appointment" })).toEqual(["1"]);
    expect(find({ areaId: "work" })).toEqual(["3"]);
    expect(find({ status: "done" })).toEqual(["2"]);
    expect(find({ status: "open" }).sort()).toEqual(["1", "3"]);
  });
});

describe("Outlook hand-off", () => {
  const appt = commitment({ id: "abc", kind: "appointment", title: "Lunch; sponsor, contact", person: "Sponsor contact", location: "Orcutt", notes: "Bring packet\nAsk about spring" });
  const timed = toOutlookEvent(appt, block({ commitment_id: "abc", starts_at: "2026-12-18T20:00:00.000Z", ends_at: "2026-12-18T21:00:00.000Z" }));
  const allDay = toOutlookEvent(commitment({ id: "m", kind: "milestone", title: "Year-end giving closes", due_date: "2026-12-31" }), undefined);

  it("has nothing to send for an undated task", () => {
    expect(toOutlookEvent(commitment({}), undefined)).toBeNull();
  });
  it("writes a timed calendar file in UTC with escaped text", () => {
    const ics = toIcs(timed!, new Date("2026-12-18T01:00:00Z"));
    expect(ics).toContain("DTSTART:20261218T200000Z\r\n");
    expect(ics).toContain("DTEND:20261218T210000Z\r\n");
    expect(ics).toContain("SUMMARY:Lunch\\; sponsor\\, contact\r\n");
    expect(ics).toContain("DESCRIPTION:With: Sponsor contact\\n\\nBring packet\\nAsk about spring\r\n");
    expect(ics).toContain("UID:abc@clearview-journal\r\n");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("writes an all-day file that ends the next day, across a year end", () => {
    const ics = toIcs(allDay!);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20270101\r\n");
  });
  it("folds long lines at 75 bytes", () => {
    const long = toOutlookEvent(commitment({ kind: "milestone", title: "x".repeat(200), due_date: DAY }), undefined)!;
    const lines = toIcs(long).split("\r\n");
    expect(Math.max(...lines.map((l) => new TextEncoder().encode(l).length))).toBeLessThanOrEqual(75);
    expect(toIcs(long).replace(/\r\n /g, "")).toContain(`SUMMARY:${"x".repeat(200)}`);
  });
  it("builds the Outlook web link", () => {
    const url = new URL(toOutlookWebUrl(timed!));
    expect(url.origin + url.pathname).toBe("https://outlook.office.com/calendar/0/deeplink/compose");
    expect(url.searchParams.get("subject")).toBe("Lunch; sponsor, contact");
    expect(url.searchParams.get("startdt")).toBe("2026-12-18T20:00:00Z");
    expect(url.searchParams.get("enddt")).toBe("2026-12-18T21:00:00Z");
    expect(url.searchParams.get("allday")).toBe("false");
    expect(url.searchParams.get("location")).toBe("Orcutt");
    const day = new URL(toOutlookWebUrl(allDay!));
    expect(day.searchParams.get("allday")).toBe("true");
    expect(day.searchParams.get("startdt")).toBe("2026-12-31");
  });
  it("makes text and a file name", () => {
    expect(toPlainText(allDay!)).toContain("(all day)");
    expect(toPlainText(timed!).split("\n")[0]).toBe("Lunch; sponsor, contact");
    expect(icsFileName(timed!)).toBe("lunch-sponsor-contact.ics");
  });
});
