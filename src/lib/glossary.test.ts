// Path: src/lib/glossary.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { matchCommands } from "./commands";
import { findTerms, GLOSSARY, term } from "./glossary";
import { HELP, HOW_TO, searchHelp } from "./help";
import { msToNextTip, tipIndex, TIPS } from "./tips";
import { FLAG_LABELS, KIND_WORDS } from "./types";

const words = GLOSSARY.flatMap((g) => g.terms);
const ctx = { today: "2026-12-23", timerRunning: false, openTasks: [] };

describe("glossary", () => {
  it("defines each word once, with a question", () => {
    expect(new Set(words.map((t) => t.word)).size).toBe(words.length);
    for (const t of words) expect(t.asks.endsWith("?")).toBe(true);
  });
  it("covers every priority and every kind of label under the name on the screen", () => {
    for (const name of [...Object.values(FLAG_LABELS), ...Object.values(KIND_WORDS).map((k) => k.field)]) expect(term(name), name).toBeDefined();
  });
  it("answers what-is questions, plurals and the old names", () => {
    const first = (q: string) => findTerms(q)[0]?.word;
    expect(first("what is a milestone")).toBe("Milestone");
    expect(first("What does Purpose mean?")).toBe("Purpose");
    expect(first("what is on deck")).toBe("Today");
    expect(first("directive")).toBe("Asked for by my supervisor");
    expect(first("categories")).toBe("Purpose");
    expect(first("tags")).toBe("Activity");
    expect(first("activities")).toBe("Activity");
    expect(findTerms("how do I back up")).toEqual([]);
    expect(findTerms("a")).toEqual([]);
  });
  it("puts the definition first in the help box", () => {
    const top = matchCommands("what is a milestone", ctx)[0];
    expect(top.action).toMatchObject({ type: "help", topic: "glossary" });
    expect(searchHelp("what is invest")[0].heading).toBe("Long-term work (was “Invest”)");
    expect(matchCommands("glossary", ctx)[0].action).toMatchObject({ type: "help", topic: "glossary" });
    expect(matchCommands("on deck", ctx).some((c) => c.label === "Go to Today")).toBe(true);
  });
  it("leaves no retired name in the help", () => {
    const { glossary: _skip, ...rest } = HELP;
    const text = JSON.stringify(rest) + JSON.stringify(HOW_TO);
    for (const old of ["On Deck", "Directive", "Invest", "Touched", "Allocated", "Carried over", "ubcategor", "Time only", "Reference"]) expect(text, old).not.toContain(old);
  });
});

describe("program tips", () => {
  it("only teaches words and topics that exist", () => {
    for (const tip of TIPS) {
      if (tip.word) expect(term(tip.word), tip.word).toBeDefined();
      else expect(HELP[tip.topic!], tip.title).toBeDefined();
    }
    expect(new Set(TIPS.map((t) => t.title)).size).toBe(TIPS.length);
  });
  it("points to the screens that are easy to miss", () => {
    const places = TIPS.flatMap((t) => (t.open ? [`${t.open.view}/${t.open.part ?? ""}`] : []));
    for (const place of ["week/upcoming", "journal/plan", "journal/contacts", "import/", "search/", "reference/"]) expect(places).toContain(place);
  });
  it("holds for two hours, then changes on the even hour", () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 23, h, m);
    expect(tipIndex(at(8))).toBe(tipIndex(at(9, 59)));
    expect(tipIndex(at(10))).toBe((tipIndex(at(8)) + 1) % TIPS.length);
    expect(msToNextTip(at(9, 30))).toBe(30 * 60_000);
    expect(msToNextTip(new Date(2026, 6, 1, 9, 30))).toBe(30 * 60_000);
  });
  it("shows someone who opens the journal at 8 each morning every tip in turn", () => {
    const seen = new Set(TIPS.map((_, i) => tipIndex(new Date(2027, 0, 1 + i, 8, 0))));
    expect(seen.size).toBe(TIPS.length);
  });
  it("moves on when asked", () => {
    const now = new Date(2026, 11, 23, 8);
    expect(tipIndex(now, 1)).toBe((tipIndex(now) + 1) % TIPS.length);
  });
});
