// Path: src/lib/commands.ts   Change type: NEW
// The command bar: turns plain words into a short list of things to do.
// Matching is done here, on the device; nothing is sent anywhere.

import { addDays, fmtShortDate, parseLocalDate } from "./dates";
import { HelpKey, searchHelp } from "./help";
import { THEME_NAMES, THEMES } from "./themes";
import { CommitmentKind, ThemeName } from "./types";

export type GoView = "today" | "journal" | "health" | "reference" | "week" | "tasks" | "expenses" | "reports" | "search" | "capture" | "year" | "import" | "settings";

export type CommandAction =
  | { type: "go"; view: GoView }
  | { type: "add_task"; title: string; dueDate: string | null }
  | { type: "new_entry"; kind: CommitmentKind; title: string }
  | { type: "new_expense"; mileage: boolean }
  | { type: "start_timer"; commitmentId: string }
  | { type: "stop_timer" }
  | { type: "search"; text: string }
  | { type: "theme"; theme: ThemeName }
  | { type: "backup" }
  | { type: "print_report" }
  | { type: "help"; topic: HelpKey; note?: string }
  | { type: "claude"; text: string };

export interface Command {
  id: string;
  label: string;
  hint: string;
  action: CommandAction;
}

export interface CommandContext {
  today: string;
  timerRunning: boolean;
  /** Open tasks a timer could be started on. */
  openTasks: { id: string; title: string }[];
}

const PLACES: { view: GoView; label: string; words: string[] }[] = [
  { view: "today", label: "Today", words: ["on deck", "deck", "today", "home", "day"] },
  { view: "journal", label: "Time and contacts", words: ["time and contacts", "time", "contacts", "journal", "log", "time journal", "timesheet", "log a call", "log call", "log a visit", "log visit", "call log", "contact log", "calls", "visits", "plan ahead", "block time"] },
  { view: "week", label: "Week", words: ["week", "calendar", "upcoming", "future appointments", "appointments"] },
  { view: "tasks", label: "Tasks", words: ["tasks", "task list", "to do", "todo"] },
  { view: "expenses", label: "Expenses", words: ["expenses", "expense journal", "reimbursement", "mileage log"] },
  { view: "reports", label: "Reports", words: ["reports", "report", "totals", "summary"] },
  { view: "search", label: "Search", words: ["search", "find"] },
  { view: "capture", label: "Speak it in", words: ["speak it in", "speak", "dictate", "claude", "capture", "visit notes"] },
  { view: "year", label: "Year plan", words: ["year plan", "year", "plan", "milestones", "fiscal year"] },
  { view: "import", label: "Outlook", words: ["outlook", "outlook import", "outlook export", "import", "export to outlook", "send to outlook", "ics", "outlook calendar"] },
  { view: "health", label: "Health", words: ["health", "health log", "pain", "pain log", "check-in", "check in", "weight", "waist", "heart", "heart rate", "heart recovery", "gym"] },
  { view: "reference", label: "Documents", words: ["reference", "documents", "case document", "case statement", "case"] },
  { view: "settings", label: "Settings", words: ["settings", "preferences", "areas", "purposes", "activities", "parts of my job", "categories", "tags", "mileage rate", "sign out"] },
];

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const SHORT_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/**
 * Splits a day off the end of a title: "call the print shop Friday" gives the
 * title and Friday's date. Understands today, tomorrow and weekday names; a
 * weekday means the next one coming, never today.
 */
export function splitDue(text: string, today: string): { title: string; dueDate: string | null } {
  const m = /^(.*?)[\s,]+(?:(?:on|by|due|for)\s+)?(?:(?:this|next)\s+)?([a-z]+)\.?$/i.exec(text.trim());
  if (!m || !m[1].trim()) return { title: text.trim(), dueDate: null };
  const word = m[2].toLowerCase();
  let dueDate: string | null = null;
  if (word === "today") dueDate = today;
  else if (word === "tomorrow") dueDate = addDays(today, 1);
  else {
    const day = WEEKDAYS.indexOf(word) >= 0 ? WEEKDAYS.indexOf(word) : SHORT_DAYS.indexOf(word.slice(0, 3)) >= 0 && word.length === 3 ? SHORT_DAYS.indexOf(word) : -1;
    if (day >= 0) dueDate = addDays(today, (day - parseLocalDate(today).getDay() + 7) % 7 || 7);
  }
  return dueDate ? { title: m[1].trim(), dueDate } : { title: text.trim(), dueDate: null };
}

const strip = (q: string, pattern: RegExp) => q.replace(pattern, "").trim();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The commands that fit what was typed, most likely first. Empty input lists the places to go. */
export function matchCommands(input: string, ctx: CommandContext): Command[] {
  const raw = input.trim().replace(/\s+/g, " ");
  const q = raw.toLowerCase();
  const out: Command[] = [];
  const add = (c: Command) => {
    if (!out.some((x) => x.id === c.id)) out.push(c);
  };
  const go = (p: (typeof PLACES)[number]) => add({ id: `go-${p.view}`, label: `Go to ${p.label}`, hint: "Open the screen", action: { type: "go", view: p.view } });

  if (q === "") {
    PLACES.forEach(go);
    return out;
  }
  // The words after a leading verb keep the capitals the user typed.
  const rest = (pattern: RegExp) => strip(raw, pattern);

  // Add something
  const taskWords = /^(?:new|add|create)\s+(?:a\s+)?(?:task|to-?do)\b:?\s*|^(?:task|todo|remind me to)\b:?\s*/i;
  if (taskWords.test(raw)) {
    const text = rest(taskWords);
    if (text) {
      const { title, dueDate } = splitDue(text, ctx.today);
      add({ id: "add-task", label: `Add task: ${cap(title)}`, hint: dueDate ? `Due ${fmtShortDate(dueDate)}` : "No due date", action: { type: "add_task", title: cap(title), dueDate } });
    } else add({ id: "new-task", label: "New task", hint: "Open the entry panel", action: { type: "new_entry", kind: "task", title: "" } });
  }
  const kinds: [CommitmentKind, RegExp, string][] = [
    ["appointment", /^(?:new|add|create|schedule)\s+(?:an?\s+)?(?:appointment|meeting|visit)\b:?\s*|^(?:appointment|meeting)\b:?\s*/i, "New appointment"],
    ["milestone", /^(?:new|add|create)\s+(?:a\s+)?(?:milestone|deadline)\b:?\s*|^milestone\b:?\s*/i, "New milestone"],
    ["log", /^(?:log|record|add)\s+(?:my\s+)?time\b:?\s*|^(?:new\s+)?time log\b:?\s*/i, "Log time already spent"],
  ];
  for (const [kind, pattern, label] of kinds) {
    if (pattern.test(raw)) {
      const title = cap(rest(pattern));
      add({ id: `new-${kind}`, label: title ? `${label}: ${title}` : label, hint: "Open the entry panel", action: { type: "new_entry", kind, title } });
    }
  }
  if (/^(?:new|add|log|record)\s+(?:an?\s+)?(?:mileage|miles|trip)\b|^mileage\b/.test(q)) add({ id: "new-mileage", label: "Log mileage", hint: "Open the expense panel", action: { type: "new_expense", mileage: true } });
  if (/^(?:new|add|log|record)\s+(?:an?\s+)?expense\b|^expense\b/.test(q)) add({ id: "new-expense", label: "New expense", hint: "Open the expense panel", action: { type: "new_expense", mileage: false } });

  // Timer
  if (/\bstop\b/.test(q) && /\b(?:timer|clock|time)\b/.test(q) && ctx.timerRunning) add({ id: "stop-timer", label: "Stop the timer", hint: "Records the time on its entry", action: { type: "stop_timer" } });
  const timerWords = /^(?:start|begin|run)\s+(?:a\s+|the\s+)?(?:timer|clock)\b(?:\s+(?:on|for))?\s*/i;
  if (timerWords.test(raw)) {
    const wanted = rest(timerWords).toLowerCase();
    ctx.openTasks
      .filter((t) => wanted === "" || t.title.toLowerCase().includes(wanted))
      .slice(0, 6)
      .forEach((t) => add({ id: `timer-${t.id}`, label: `Start timer: ${t.title}`, hint: "Stops any timer already running", action: { type: "start_timer", commitmentId: t.id } }));
  }

  // Find
  const findWords = /^(?:find|search(?:\s+for)?|look up|show me)\s+/i;
  if (findWords.test(raw) && rest(findWords)) add({ id: "search", label: `Search entries for “${rest(findWords)}”`, hint: "Open Search", action: { type: "search", text: rest(findWords) } });

  // Themes, backup, print
  if (/\b(?:theme|colors?|colours?)\b/.test(q)) {
    const named = THEME_NAMES.filter((name) => q.includes(name) || THEMES[name].label.toLowerCase().split(/\s+/).some((w) => w.length > 3 && q.includes(w)));
    (named.length > 0 ? named : THEME_NAMES).forEach((name) => add({ id: `theme-${name}`, label: `Theme: ${THEMES[name].label}`, hint: THEMES[name].description, action: { type: "theme", theme: name } }));
  }
  if (/\bback\s?up\b/.test(q)) add({ id: "backup", label: "Download a backup", hint: "Saves your whole journal as one file", action: { type: "backup" } });
  if (/^(?:print|pdf)\b|\b(?:print|pdf)\s+(?:the\s+|a\s+|my\s+)?report\b|\bsave as pdf\b/.test(q)) add({ id: "print", label: "Print the report", hint: "Opens Reports, then the print window", action: { type: "print_report" } });

  // A question is answered from the help before any screen is offered.
  const isQuestion = /^(?:how|why|what|where|when|can|does|do|is)\b/.test(q);
  const helpHits = () =>
    searchHelp(raw, 4).forEach((hit, i) => add({ id: `help-${i}`, label: `Help: ${hit.heading}`, hint: hit.text, action: { type: "help", topic: hit.topic, note: hit.text } }));
  if (isQuestion) helpHits();

  // Go somewhere
  const where = strip(q, /^(?:go to|open|show|take me to|view)\s+(?:the\s+|my\s+)?/);
  const hasWord = (w: string) => new RegExp(`(?:^|\\s)${w}(?:\\s|$)`).test(where);
  PLACES.filter((p) => p.words.some((w) => w === where || (where.length > 1 && w.startsWith(where)) || hasWord(w))).forEach(go);

  // Help
  if (/^glossary$|\bwords\b|\bdefinitions?\b/.test(q)) add({ id: "help-glossary", label: "Help: Glossary", hint: "Every word on these screens, in plain language", action: { type: "help", topic: "glossary" } });
  if (/\b(?:help|command|commands|shortcut|shortcuts|ctrl)\b/.test(q)) add({ id: "help-commands", label: "Help: the command bar", hint: "What you can type here", action: { type: "help", topic: "commands" } });
  if (!isQuestion) helpHits();

  // Always last: hand the words to Claude.
  const shown = out.slice(0, 8);
  if (raw.length > 8) shown.push({ id: "claude", label: "Send to Claude to sort out", hint: "Opens Speak it in with these words", action: { type: "claude", text: raw } });
  return shown;
}
