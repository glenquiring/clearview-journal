// Path: src/lib/tips.ts   Change type: NEW
// The program tips on Today. One shows at a time and changes every two hours by
// the clock on this device. Some explain a word, some suggest a habit, and some
// point to a feature that is easy to miss.

import { GoView } from "./commands";
import { HelpKey } from "./help";

/** A tab or list inside a screen that a tip can open directly. */
export type ScreenPart = "upcoming" | "week" | "contacts" | "plan";

export interface Tip {
  title: string;
  text: string;
  /** A glossary word this tip teaches. "Learn more" opens its definition. */
  word?: string;
  /** Otherwise, the help topic "Learn more" opens. */
  topic?: HelpKey;
  /** The screen this tip is about. "Take me there" opens it. */
  open?: { view: GoView; part?: ScreenPart };
}

export const TIP_HOURS = 2;

export const TIPS: Tip[] = [
  { title: "Overdue has three answers", text: "Do it, give it a new date, or drop it. Leaving it red is the only choice that teaches you nothing.", word: "Overdue" },
  { title: "Send a month to Outlook at once", text: "The Outlook screen puts many entries into one calendar file. It marks what was sent, so nothing goes twice.", topic: "import", open: { view: "import" } },
  { title: "Say it out loud", text: "On Speak it in, say several things at once: a meeting, a task, an expense. Claude sorts them, and nothing is saved until you agree.", topic: "capture", open: { view: "capture" } },
  { title: "See the whole year first", text: "Put board meetings, appeals, events and report deadlines on the Year plan. Federal holidays are already there.", word: "Milestone", open: { view: "year" } },
  { title: "Search by a person's name", text: "Search finds every visit, task and note that mentions them, on one screen.", topic: "search", open: { view: "search" } },
  { title: "Fill the gaps", text: "Time and contacts marks stretches you didn't log. Fill them in the same day, while you still know what happened.", word: "Unlogged", open: { view: "journal" } },
  { title: "Count the repeated work", text: "Twenty-five thank-you calls is one task with a number to reach. Press “One more done” after each call.", word: "Number to reach" },
  { title: "Keep the paper receipt here", text: "Add a photo or PDF of the receipt to an expense when you pay. “Export as CSV” then gives you the list for reimbursement.", topic: "expenses", open: { view: "expenses" } },
  { title: "Does it still belong?", text: "A task marked “Unfinished from before” has been on the list since an earlier day. Finish it, book time for it, or take the star off.", word: "Unfinished from before" },
  { title: "Protect the long-term work", text: "Work that pays off later rarely feels urgent. Mark it, then book time for it before the week fills up.", word: "Long-term work" },
  { title: "Talk through a visit", text: "After a donor visit, open Speak it in and choose “Visit notes”. Claude drafts a summary and the next steps for you to check.", topic: "capture", open: { view: "capture" } },
  { title: "Let Outlook carry the date", text: "Open a saved appointment and choose “Send to Outlook”. If you change it here later, change it there too.", word: "Send to Outlook" },
  { title: "Look back every week", text: "Open Time and contacts, then Week. Ask one question: did my hours go where I said they would?", topic: "journal", open: { view: "journal", part: "week" } },
  { title: "A page for your supervisor", text: "In Reports, choose the Timesheet layout for a one-page list of your hours. Names of the people you met stay off unless you add them.", topic: "reports", open: { view: "reports" } },
  { title: "Make the review repeat", text: "Add a weekly or monthly appointment to look at your own record, and set it to repeat. You won't have to remember to do it.", word: "Repeats" },
  { title: "Two ways to add up shared time", text: "“Counted in full” shows every hour that included a purpose. “Split evenly” shows its share. Use the second when the total has to add up.", word: "Split evenly" },
  { title: "Keep files close by", text: "Documents holds the papers you open again and again, such as the case document.", word: "Documents", open: { view: "reference" } },
  { title: "Ask in plain words", text: "Press Ctrl + K, or open Help, and type a question such as “what is a milestone” or “how do I log a call”.", topic: "commands" },
  { title: "Before you print a timesheet", text: "Choose your work area in Reports first. Otherwise your personal time is included.", topic: "reports", open: { view: "reports" } },
  { title: "Ask for less", text: "Some areas need only a plain list. In Settings, Areas, untick “Ask for purpose and activity”, and the form gets shorter.", topic: "settings", open: { view: "settings" } },
  { title: "Keep your own copy", text: "Download a backup at the end of each month. It is your record, and it should not depend on one place.", word: "Backup", open: { view: "settings" } },
  { title: "Start with an honest list", text: "Star only what you can finish today. If the list is longer than the day, move something now, not at 5 o'clock.", word: "Today's list" },
  { title: "A due date is not a plan", text: "The due date says when a task must be finished. Book time to say when you'll do the work.", word: "Book time" },
  { title: "See everything ahead", text: "On Week, press “Upcoming”. It lists every appointment, holiday, milestone and dated task to come, soonest first, by month.", topic: "week", open: { view: "week", part: "upcoming" } },
  { title: "What is this work for?", text: "Give each entry a purpose. At the end of the week you'll see what your hours went toward, not only how many there were.", word: "Purpose" },
  { title: "Time went in, nothing came out", text: "An outlined square means you worked on a task but finished nothing. Two or three in a row usually mean the next step is too big. Split it.", word: "Worked on, nothing finished" },
  { title: "Jump to any date", text: "On Week, “Go to a date” opens the week holding the date you pick, however far off. No need to press the arrow again and again.", topic: "week", open: { view: "week" } },
  { title: "Write it down when it ends", text: "Log a call before you start the next thing. By Friday, memory is mostly guessing.", word: "Call or visit" },
  { title: "Ask what the plan didn't know", text: "When actual time runs over planned time, look for what the plan missed. Then plan the next one with it in mind.", word: "Difference" },
  { title: "Look at one part of your life", text: "The area buttons under the date show one area at a time. If something seems to be missing, tap “All”.", word: "Area", open: { view: "tasks" } },
  { title: "Make finished visible", text: "Break a task into steps you can check off. The first open one is marked Next, so you never have to work out where you were.", word: "Step" },
  { title: "Delegated is still yours", text: "Someone else is doing the work, but you still answer for it. Put a date on the task so you remember to check.", word: "Delegated" },
  { title: "Block out a whole day at once", text: "In Time and contacts, “Plan ahead” reserves several stretches of time in one step.", topic: "journal", open: { view: "journal", part: "plan" } },
  { title: "When nothing moves", text: "“No movement” is not a mark against you. Ask what is holding the task up: information, a decision, or another person.", word: "No movement" },
  { title: "Purpose or activity?", text: "Purpose is what the work is for. Activity is what you were doing. Writing is an activity; the spring appeal is a purpose.", word: "Activity" },
  { title: "What did we talk about last time?", text: "“Calls & visits” in Time and contacts lists every conversation, newest first. Find one by name before you pick up the phone.", word: "Call or visit", open: { view: "journal", part: "contacts" } },
  { title: "Follow up while you remember", text: "When you log a call or visit, add the follow-up task in the same form. It keeps the person's name.", word: "Follow-up task" },
];

const SLOT_MS = TIP_HOURS * 3_600_000;
/** The clock time on this device, as if it were UTC, so tips change on even hours wherever you are. */
const wallClock = (now: Date) => now.getTime() - now.getTimezoneOffset() * 60_000;

/** The tip for this two-hour stretch. `ahead` counts presses of "Next tip". */
export function tipIndex(now: Date, ahead = 0): number {
  return (Math.floor(wallClock(now) / SLOT_MS) + ahead) % TIPS.length;
}

/** Milliseconds until the next tip is due. */
export function msToNextTip(now: Date): number {
  return SLOT_MS - (wallClock(now) % SLOT_MS);
}
