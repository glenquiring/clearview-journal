// Path: src/lib/types.ts   Change type: REPLACEMENT (Phase 2: adds Tag and TagLink)
// The ledger records (expense lines arrive in Phase 3).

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

export interface Tag {
  id: string;
  name: string;
  color: AreaColor;
}

/** One tag on one commitment. */
export interface TagLink {
  commitment_id: string;
  tag_id: string;
}

export interface Settings {
  theme: ThemeName;
  hidden_area_ids: string[];
}

export const FLAG_LABELS: Record<PriorityFlag, string> = {
  executive_directive: "Directive",
  hard_deadline: "Hard deadline",
  strategic_investment: "Invest",
  annual_plan: "Annual plan",
  delegated: "Delegated",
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
