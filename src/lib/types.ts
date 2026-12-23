// Path: src/lib/types.ts   Change type: REPLACEMENT (Phase 7: adds repeat rules and import fields)
// The ledger records: commitments, time blocks, expense lines.

export type CommitmentKind = "appointment" | "task" | "milestone" | "log";
export type BlockKind = "planned" | "actual";
export type PriorityFlag =
  | "executive_directive"
  | "hard_deadline"
  | "strategic_investment"
  | "annual_plan"
  | "delegated";
export type AreaColor = "primary" | "accent" | "violet" | "amber" | "rose" | "sky";
export type ThemeName = "navy" | "slate" | "forest" | "plum" | "contrast";

export interface Area {
  id: string;
  name: string;
  color: AreaColor;
  sort_order: number;
  /** Whether its entries are asked for a purpose, a part of my job and an activity. */
  asks_purpose: boolean;
}

export interface Commitment {
  id: string;
  kind: CommitmentKind;
  title: string;
  area_id: string | null;
  person: string | null;
  location: string | null;
  notes: string | null;
  /** Calendar date with no time, as YYYY-MM-DD. */
  due_date: string | null;
  priority_flag: PriorityFlag | null;
  delegated_to: string | null;
  done: boolean;
  done_at: string | null;
  sent_to_outlook_at: string | null;
  created_at: string;
  updated_at: string;
  /** Set on an occurrence of a repeating entry. */
  /** Who added the entry when it was not typed into the app, such as "duet" (migration 008). */
  source?: string | null;
  /** A journal entry that records a contact with someone (migration 007). */
  contact_type?: ContactType | null;
  outcome?: Outcome | null;
  repeat_id?: string | null;
  repeat_on?: string | null;
  /** Set on an event imported from a calendar file. */
  external_uid?: string | null;
  /** The day it was put on today's list, as YYYY-MM-DD (migration 014). */
  starred_on?: string | null;
  /** Repeated work: the number to reach. A task has this or steps, not both. */
  count_target?: number | null;
}

/** One step inside a task (migration 014). */
export interface TaskStep {
  id: string;
  commitment_id: string;
  title: string;
  sort_order: number;
  /** When it was finished; null while it is still to do. */
  done_at: string | null;
  created_at: string;
}

/** One addition to a task's count. */
export interface TaskCount {
  id: string;
  commitment_id: string;
  amount: number;
  counted_at: string;
}

export interface TimeBlock {
  id: string;
  commitment_id: string;
  kind: BlockKind;
  /** ISO timestamp. */
  starts_at: string;
  /** ISO timestamp; null only while a timer is running. */
  ends_at: string | null;
}

export type ContactType = "call" | "visit" | "meeting" | "meal";
export type Outcome = "connected" | "left_message" | "no_answer" | "rescheduled";

export const CONTACT_LABELS: Record<ContactType, string> = { call: "Phone call", visit: "Personal visit", meeting: "Meeting", meal: "Coffee or lunch" };
export const CONTACT_ORDER: ContactType[] = ["call", "visit", "meeting", "meal"];
export const OUTCOME_LABELS: Record<Outcome, string> = { connected: "Connected", left_message: "Left message", no_answer: "No answer", rescheduled: "Rescheduled" };
export const OUTCOME_ORDER: Outcome[] = ["connected", "left_message", "no_answer", "rescheduled"];

/** A file kept for reference, such as the current case document. */
export interface ReferenceDocument {
  id: string;
  title: string;
  period: string | null;
  note: string | null;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

export type TagKind = "tag" | "category" | "subcategory";

/** The three kinds of label, in the order they are shown, and how each is named. */
export const LABEL_KINDS: TagKind[] = ["category", "subcategory", "tag"];
export const KIND_WORDS: Record<TagKind, { title: string; one: string; a: string; field: string }> = {
  category: { title: "Purposes", one: "purpose", a: "a purpose", field: "Purpose" },
  subcategory: { title: "Parts of my job", one: "part of my job", a: "a part of my job", field: "Part of my job" },
  tag: { title: "Activities", one: "activity", a: "an activity", field: "Activity" },
};
/** The filter that offers all three kinds of label. */
export const ANY_LABEL = "Purpose, part of my job or activity";
/** The totals keep time with no label under a fixed key; this is how the screens name it. */
const UNLABELED: Record<string, string> = {
  "No category": "Purpose not chosen",
  "No subcategory": "Part of my job not chosen",
  "No tag": "Activity not chosen",
};
export const labelText = (label: string) => UNLABELED[label] ?? label;

/** A label on an entry. A category says what the time serves; a tag says what kind of activity it was. */
export interface Tag {
  id: string;
  name: string;
  color: AreaColor;
  kind: TagKind;
  /** A subcategory belongs to one area and is offered only on entries in it. */
  area_id?: string | null;
}

/** One tag on one commitment. */
export interface TagLink {
  commitment_id: string;
  tag_id: string;
}

export interface Settings {
  theme: ThemeName;
  hidden_area_ids: string[];
  /** Dollars per mile, set by the user; null until set. */
  mileage_rate: number | null;
}

export const FLAG_LABELS: Record<PriorityFlag, string> = {
  executive_directive: "Asked for by my supervisor",
  hard_deadline: "Hard deadline",
  strategic_investment: "Long-term work",
  annual_plan: "Annual plan",
  delegated: "Delegated",
};

/** The question under each priority. */
export const FLAG_ASKS: Record<PriorityFlag, string> = {
  executive_directive: "Who is waiting on this?",
  hard_deadline: "What happens if I miss it?",
  strategic_investment: "What will this make possible later?",
  annual_plan: "Which part of the plan is this?",
  delegated: "When will I check on it?",
};

export const FLAG_ORDER: PriorityFlag[] = [
  "executive_directive",
  "hard_deadline",
  "strategic_investment",
  "annual_plan",
  "delegated",
];

export const KIND_LABELS: Record<CommitmentKind, string> = {
  task: "Task",
  appointment: "Appointment",
  milestone: "Milestone",
  log: "Time log",
};

export type PaidWith = "own_card" | "own_cash" | "org_card";
export type ExpenseStatus = "to_submit" | "submitted" | "reimbursed";

export interface ExpenseCategory {
  id: string;
  name: string;
  sort_order: number;
}

export interface ExpenseLine {
  id: string;
  /** Calendar date, YYYY-MM-DD. */
  spent_on: string;
  /** Who was paid; for mileage, the trip. */
  payee: string;
  category_id: string | null;
  area_id: string | null;
  commitment_id: string | null;
  paid_with: PaidWith;
  /** An ordinary expense. Null on a mileage line. */
  amount_cents: number | null;
  /** A mileage line. Null on an ordinary expense. */
  miles: number | null;
  rate_per_mile: number | null;
  /** Worked out by the database from the fields above; never sent to it. */
  total_cents: number;
  /** Null when paid on an organization card. */
  status: ExpenseStatus | null;
  submitted_on: string | null;
  reimbursed_on: string | null;
  note: string | null;
}

/** A stored photo of a paper receipt. */
export interface ExpensePhoto {
  id: string;
  expense_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
}

export const PAID_WITH_LABELS: Record<PaidWith, string> = {
  own_card: "My card",
  own_cash: "My cash",
  org_card: "Organization card",
};

export const STATUS_LABELS: Record<ExpenseStatus, string> = {
  to_submit: "To submit",
  submitted: "Submitted",
  reimbursed: "Reimbursed",
};

/** The rule behind a repeating entry. Each occurrence is an ordinary commitment. */
export interface Repeat {
  id: string;
  kind: "appointment" | "task" | "milestone";
  title: string;
  area_id: string | null;
  person: string | null;
  location: string | null;
  notes: string | null;
  priority_flag: PriorityFlag | null;
  delegated_to: string | null;
  tag_ids: string[];
  /** Appointments only, as HH:MM:SS local time of day. */
  start_time: string | null;
  end_time: string | null;
  frequency: "daily" | "weekdays" | "weekly" | "monthly" | "yearly";
  every: number;
  starts_on: string;
  ends_on: string | null;
  generated_through: string | null;
}

/** How a source is shown: "duet" reads "Duet". */
export function sourceLabel(source: string): string {
  return source.charAt(0).toUpperCase() + source.slice(1);
}
