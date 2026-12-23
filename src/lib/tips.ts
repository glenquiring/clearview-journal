// Path: src/lib/tips.ts   Change type: NEW
// The program tips on Today. One shows at a time and changes every two hours by
// the clock on this device. Some explain a word; the rest suggest a habit.

import { HelpKey } from "./help";

export interface Tip {
  title: string;
  text: string;
  /** A glossary word this tip teaches. "Learn more" opens its definition. */
  word?: string;
  /** Otherwise, the help topic "Learn more" opens. */
  topic?: HelpKey;
}

export const TIP_HOURS = 2;

export const TIPS: Tip[] = [
  { title: "Start with an honest list", text: "Star only what you can finish today. If the list is longer than the day, move something now, not at 5 o'clock.", word: "Today's list" },
  { title: "A due date is not a plan", text: "The due date says when a task must be finished. Book time to say when you'll do the work.", word: "Book time" },
  { title: "What is this work for?", text: "Give each entry a purpose. At the end of the week you'll see what your hours went toward, not only how many there were.", word: "Purpose" },
  { title: "Time went in, nothing came out", text: "An outlined square means you worked on a task but finished nothing. Two or three in a row usually mean the next step is too big. Split it.", word: "Worked on, nothing finished" },
  { title: "Write it down when it ends", text: "Log a call before you start the next thing. By Friday, memory is mostly guessing.", word: "Call or visit" },
  { title: "Ask what the plan didn't know", text: "When actual time runs over planned time, look for what the plan missed. Then plan the next one with it in mind.", word: "Difference" },
  { title: "Make finished visible", text: "Break a task into steps you can check off. The first open one is marked Next, so you never have to work out where you were.", word: "Step" },
  { title: "Delegated is still yours", text: "Someone else is doing the work, but you still answer for it. Put a date on the task so you remember to check.", word: "Delegated" },
  { title: "When nothing moves", text: "“No movement” is not a mark against you. Ask what is holding the task up: information, a decision, or another person.", word: "No movement" },
  { title: "Purpose or activity?", text: "Purpose is what the work is for. Activity is what you were doing. Writing is an activity; the spring appeal is a purpose.", word: "Activity" },
  { title: "Follow up while you remember", text: "When you log a call or visit, add the follow-up task in the same form. It keeps the person's name.", word: "Follow-up task" },
  { title: "Overdue has three answers", text: "Do it, give it a new date, or drop it. Leaving it red is the only choice that teaches you nothing.", word: "Overdue" },
  { title: "Say it out loud", text: "On Speak it in, say several things at once: a meeting, a task, an expense. Claude sorts them, and nothing is saved until you agree.", topic: "capture" },
  { title: "See the whole year first", text: "Put board meetings, appeals, events and report deadlines on the Year plan. Everything else gets planned around them.", word: "Milestone" },
  { title: "Fill the gaps", text: "Time and contacts marks stretches you didn't log. Fill them in the same day, while you still know what happened.", word: "Unlogged" },
  { title: "Count the repeated work", text: "Twenty-five thank-you calls is one task with a number to reach. Press “One more done” after each call.", word: "Number to reach" },
  { title: "Does it still belong?", text: "A task marked “Unfinished from before” has been on the list since an earlier day. Finish it, book time for it, or take the star off.", word: "Unfinished from before" },
  { title: "Protect the long-term work", text: "Work that pays off later rarely feels urgent. Mark it, then book time for it before the week fills up.", word: "Long-term work" },
  { title: "Let Outlook carry the date", text: "Open a saved appointment and choose “Send to Outlook”. If you change it here later, change it there too.", word: "Send to Outlook" },
  { title: "Look back every week", text: "Open Time and contacts, then Week. Ask one question: did my hours go where I said they would?", topic: "journal" },
  { title: "Make the review repeat", text: "Add a weekly or monthly appointment to look at your own record, and set it to repeat. You won't have to remember to do it.", word: "Repeats" },
  { title: "Two ways to add up shared time", text: "“Counted in full” shows every hour that included a purpose. “Split evenly” shows its share. Use the second when the total has to add up.", word: "Split evenly" },
  { title: "Ask in plain words", text: "Press Ctrl + K, or open Help, and type a question such as “what is a milestone” or “how do I log a call”.", topic: "commands" },
  { title: "Before you print a timesheet", text: "Choose your work area in Reports first. Otherwise your personal time is included.", topic: "reports" },
  { title: "Keep your own copy", text: "Download a backup at the end of each month. It is your record, and it should not depend on one place.", word: "Backup" },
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
