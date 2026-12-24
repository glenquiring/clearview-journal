// Path: src/lib/glossary.ts   Change type: NEW
// Every word on the Journal's screens that could need explaining, once. Help,
// the command bar, the question marks beside words and the program tips all
// read from this list, so a word cannot mean two things on two screens.
//
// The rule for a name: someone new should be able to read the label and say
// what it does. The glossary confirms a meaning; it does not rescue a bad label.

export interface GlossaryTerm {
  word: string;
  means: string;
  /** The question the word helps you ask. */
  asks: string;
  /** What the screens called it before December 23, 2026. Still found by search. */
  was?: string;
  /** Other words someone might type for it. */
  also?: string[];
}

export interface GlossaryGroup {
  heading: string;
  terms: GlossaryTerm[];
}

export const GLOSSARY: GlossaryGroup[] = [
  {
    heading: "Your day",
    terms: [
      { word: "Today", was: "On Deck", means: "One day at a glance: your schedule, your list and the time you've recorded.", asks: "What will I get done today?" },
      { word: "Today's list", means: "Tasks you starred, plus any that are due, overdue or booked for today.", asks: "Is this list honest for one day?", also: ["star", "starred"] },
      { word: "Schedule", means: "Everything today with a set time.", asks: "Where is my open time?" },
      { word: "Book time", means: "Set aside hours to work on a task. The due date is when it must be finished; booked time is when you'll do it.", asks: "When will I actually do this?", also: ["booked time", "booking"] },
      { word: "Unfinished from before", was: "Carried over", means: "A starred task you didn't finish on an earlier day.", asks: "Does this still belong on today's list?" },
    ],
  },
  {
    heading: "What you put in",
    terms: [
      { word: "Entry", means: "Anything you add: a task, appointment, milestone or time log.", asks: "Which kind is this?" },
      { word: "Task", means: "Something to do.", asks: "What will finished look like?" },
      { word: "Appointment", means: "A meeting with a start and an end, or something that takes the whole day.", asks: "What do I need beforehand?" },
      { word: "Milestone", means: "A date that matters, with no set hour, such as a gala or a report deadline.", asks: "What has to happen before this?" },
      { word: "Time log", means: "Time you already spent, written down afterward.", asks: "Where did it go?" },
      { word: "Step", means: "One piece of a task you can finish and check off. The first unfinished one is marked Next.", asks: "What comes next?", also: ["next"] },
      { word: "Number to reach", means: "A count for repeated work, such as 25 calls.", asks: "How many are left?", also: ["count", "counting"] },
      { word: "Repeats", means: "An entry that comes back on a schedule you choose.", asks: "How often should I look at this again?" },
    ],
  },
  {
    heading: "Is it moving?",
    terms: [
      { word: "Moved forward", means: "A day you finished a step, raised a count or completed the task.", asks: "What helped?" },
      { word: "Worked on, nothing finished", was: "Time only", means: "A day you recorded time on a task but completed nothing.", asks: "Is the next step too big?" },
      { word: "No movement", means: "You started this, and nothing has been finished for seven days or more.", asks: "What is holding it up?" },
      { word: "Overdue", means: "The due date has passed and the task is still open.", asks: "Do it, set a new date, or drop it?" },
    ],
  },
  {
    heading: "Your time",
    terms: [
      { word: "Time and contacts", was: "Journal", means: "The screen where you log your time and keep a record of calls and visits.", asks: "Where did my time go, and who did I talk with?" },
      { word: "Planned", means: "Time you scheduled.", asks: "What did I expect?" },
      { word: "Actual", means: "Time you recorded, by timer or by hand.", asks: "What happened?" },
      { word: "Difference", means: "Actual time minus planned time.", asks: "What did the plan not know?" },
      { word: "Unlogged", means: "A gap of 15 minutes or more between two entries.", asks: "What was I doing then?" },
      { word: "Counted in full", was: "Touched", means: "The whole length of every entry with this purpose, even if it had other purposes too. Shared time is counted more than once.", asks: "How many hours included this?" },
      { word: "Split evenly", was: "Allocated", means: "Each entry's time divided equally among its purposes, so the column adds up to the total.", asks: "What was this purpose's share of my hours?" },
    ],
  },
  {
    heading: "How work is sorted",
    terms: [
      { word: "Area", means: "A big division of your life, such as Work or Personal.", asks: "Which part of my life is this?" },
      { word: "Purpose", was: "Category", means: "What the work is for, such as a campaign or a project.", asks: "What is this work for?" },
      { word: "Part of my job", was: "Subcategory", means: "One of your duties inside an area, such as Major gifts.", asks: "Which of my duties is this?" },
      { word: "Activity", was: "Tag", means: "What you were doing, such as writing or donor contact.", asks: "What was I doing?" },
      { word: "Priority", means: "Why a task comes before others.", asks: "What makes this matter?" },
      { word: "Asked for by my supervisor", was: "Directive", means: "Work the person you report to requested.", asks: "Who is waiting on this?" },
      { word: "Hard deadline", means: "A date that can't move. These also show on the Year plan.", asks: "What happens if I miss it?" },
      { word: "Long-term work", was: "Invest", means: "Work that pays off later.", asks: "What will this make possible later?" },
      { word: "Annual plan", means: "Work from your plan for the year.", asks: "Which part of the plan is this?" },
      { word: "Delegated", means: "Your work, with someone else doing it. You still answer for it.", asks: "When will I check on it?" },
    ],
  },
  {
    heading: "People and records",
    terms: [
      { word: "Call or visit", means: "A record of who you spoke with, how it went and your notes.", asks: "What did I learn?" },
      { word: "Outcome", means: "How a call or visit ended: connected, left message, no answer or rescheduled.", asks: "What do I do now?" },
      { word: "Follow-up task", means: "A task made from a call or visit.", asks: "What did I say I'd do?" },
      { word: "Documents", was: "Reference", means: "Files kept beside your entries, such as the case document.", asks: "What do I need close by?" },
      { word: "Send to Outlook", means: "Copy an entry to your Outlook calendar. Later changes here don't follow it.", asks: "Does this need to be on my work calendar?" },
      { word: "Bring in from Outlook", means: "Add events from an Outlook calendar file. Bringing in the same file twice adds nothing.", asks: "What is already on my calendar?" },
      { word: "Paper receipt", means: "A photo or PDF showing what you paid.", asks: "Can I show this expense?" },
      { word: "Backup", means: "A file holding a copy of your entries. Photos and documents aren't in it.", asks: "When did I last save one?" },
      { word: "Connected app", means: "A program you allowed to read your tasks, such as Claude.", asks: "Do I still want it to have access?" },
    ],
  },
];

const TERMS = GLOSSARY.flatMap((g) => g.terms);

/** A term by its present name. */
export function term(word: string): GlossaryTerm | undefined {
  return TERMS.find((t) => t.word === word);
}

const plain = (s: string) => s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const singular = (s: string) => s.replace(/ies$/, "y").replace(/s$/, "");

/**
 * Terms being asked about by name: "what is a milestone", "what does Purpose
 * mean", "tags", or a name the Journal no longer uses. Best match first.
 */
export function findTerms(query: string): GlossaryTerm[] {
  const asked = plain(query)
    .replace(/^(what is|what are|whats|what does|what do|define|meaning of|glossary)\s+/, "")
    .replace(/^(an|a|the)\s+/, "")
    .replace(/\s+(mean|means|for)$/, "");
  if (asked.length < 3) return [];
  const names = (t: GlossaryTerm) => [t.word, t.was, ...(t.also ?? [])].filter((n): n is string => Boolean(n)).map(plain);
  const same = (a: string, b: string) => a === b || singular(a) === singular(b);
  const exact = TERMS.filter((t) => names(t).some((n) => same(n, asked)));
  return exact.length > 0 ? exact : TERMS.filter((t) => names(t).some((n) => n.startsWith(asked)));
}
