// Path: src/lib/store.tsx   Change type: REPLACEMENT (today's list, steps and counting)
// The one place that reads and writes the ledger. Views never talk to
// Supabase directly and never keep their own copy of ledger data.

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { currentBlocks } from "./ledger";
import { focusedArea, hiddenFor } from "./areas";
import { addDays, combine, localDateStr } from "./dates";
import { ImportedEvent } from "./icsImport";
import { blocksOf, runningBlock } from "./ledger";
import { countsOf, stepsOf } from "./progress";
import { MAX_PHOTO_BYTES, photoProblem, preparePhoto } from "./photo";
import { horizonDays, occurrences, RepeatRule } from "./repeats";
import { supabase } from "./supabase";
import { applyTheme, isThemeName } from "./themes";
import {
  Area, AreaColor, Commitment, CommitmentKind, ExpenseCategory, ExpenseLine, ExpensePhoto, ExpenseStatus, PaidWith,
  PriorityFlag, Repeat, Settings, Tag, TagLink, ThemeName, TimeBlock,
  TagKind,
  TaskCount,
  TaskStep,
  ContactType,
  Outcome,
} from "./types";

const AREA_COLS = "id,name,color,sort_order,asks_purpose";
const COMMITMENT_COLS =
  "id,kind,title,area_id,person,location,notes,due_date,priority_flag,delegated_to,done,done_at,sent_to_outlook_at,created_at,updated_at,repeat_id,repeat_on,external_uid,contact_type,outcome,source,starred_on,count_target";
const REPEAT_COLS =
  "id,kind,title,area_id,person,location,notes,priority_flag,delegated_to,tag_ids,start_time,end_time,frequency,every,starts_on,ends_on,generated_through";
const BLOCK_COLS = "id,commitment_id,kind,starts_at,ends_at";
const STEP_COLS = "id,commitment_id,title,sort_order,done_at,created_at";
const COUNT_COLS = "id,commitment_id,amount,counted_at";
const TAG_COLS = "id,name,color,kind,area_id";
const LINK_COLS = "commitment_id,tag_id";
const SETTINGS_COLS = "theme,hidden_area_ids,mileage_rate";
const CATEGORY_COLS = "id,name,sort_order";
const EXPENSE_COLS =
  "id,spent_on,payee,category_id,area_id,commitment_id,paid_with,amount_cents,miles,rate_per_mile,total_cents,status,submitted_on,reimbursed_on,note";
const PHOTO_COLS = "id,expense_id,storage_path,file_name,mime_type,size_bytes";
const PHOTO_BUCKET = "expense-photos";
const CACHE_KEY = "cj_cache_v4";
/** Finished work older than this is not loaded onto the device. */
const HISTORY_DAYS = 400;
/** Supabase returns at most this many rows per request, so longer lists are read in pages. */
const PAGE = 1000;

const DEFAULT_AREAS: { name: string; color: AreaColor }[] = [
  { name: "Work", color: "primary" },
  { name: "Development Plan", color: "accent" },
  { name: "Personal", color: "violet" },
  { name: "Home", color: "amber" },
];

const DEFAULT_CATEGORIES = ["Meals", "Mileage", "Parking and travel", "Printing and supplies", "Dues and events", "Other"];

/** What the user enters for an expense line. The total is never part of it. */
export interface ExpenseInput {
  spent_on: string;
  payee: string;
  category_id: string | null;
  area_id: string | null;
  commitment_id: string | null;
  paid_with: PaidWith;
  /** An ordinary expense; null for mileage. */
  amount_cents: number | null;
  /** Mileage; both null for an ordinary expense. */
  miles: number | null;
  rate_per_mile: number | null;
  /** Ignored for organization-card lines, which carry no status. */
  status: ExpenseStatus;
  note: string | null;
}

export interface Span {
  start: Date;
  end: Date;
}

export interface CommitmentInput {
  kind: CommitmentKind;
  title: string;
  area_id: string | null;
  person?: string | null;
  location?: string | null;
  notes?: string | null;
  due_date?: string | null;
  priority_flag?: PriorityFlag | null;
  delegated_to?: string | null;
  /** A contact entry. Left out, an update keeps what is stored. */
  contact_type?: ContactType | null;
  outcome?: Outcome | null;
  /** A new task: put it on today's list. Left out, an update keeps what is stored. */
  starred_on?: string | null;
  /** Appointment: the planned block. */
  planned?: Span;
  /** Time log: the actual block. */
  actual?: Span;
  /** Tags on the commitment; omitted means leave them as they are. */
  tag_ids?: string[];
}

interface Snapshot {
  areas: Area[];
  commitments: Commitment[];
  blocks: TimeBlock[];
  tags: Tag[];
  links: TagLink[];
  categories: ExpenseCategory[];
  expenses: ExpenseLine[];
  photos: ExpensePhoto[];
  repeats: Repeat[];
  steps: TaskStep[];
  counts: TaskCount[];
  settings: Settings;
}

interface LedgerContext extends Snapshot {
  loading: boolean;
  /** True when showing the last copy saved on this device because the server could not be reached. */
  offline: boolean;
  error: string | null;
  /** The one area being shown, or null when all are. */
  focusAreaId: string | null;
  /** Where a new entry goes unless told otherwise: the area being shown, else the first. */
  defaultAreaId: string | null;
  /** Commitments in the area being shown. Reports and Search read `commitments` and have their own area choice. */
  visible: Commitment[];
  clearError: () => void;
  reload: () => Promise<void>;
  addCommitment: (input: CommitmentInput) => Promise<boolean>;
  updateCommitment: (id: string, input: CommitmentInput) => Promise<boolean>;
  deleteCommitment: (id: string) => Promise<boolean>;
  setDone: (id: string, done: boolean) => Promise<boolean>;
  startTimer: (commitmentId: string) => Promise<boolean>;
  stopTimer: () => Promise<boolean>;
  addActual: (commitmentId: string, span: Span) => Promise<boolean>;
  deleteBlock: (blockId: string) => Promise<boolean>;
  /** Changes when a finished stretch of time started and ended. */
  updateBlock: (blockId: string, span: Span) => Promise<boolean>;
  /** Books time to work on a task. It shows in the schedule. */
  bookTime: (taskId: string, span: Span) => Promise<boolean>;
  addArea: (name: string, color: AreaColor) => Promise<boolean>;
  updateArea: (id: string, patch: Partial<Pick<Area, "name" | "color" | "asks_purpose">>) => Promise<boolean>;
  deleteArea: (id: string) => Promise<boolean>;
  setTheme: (theme: ThemeName) => Promise<boolean>;
  /** Shows one area, or all of them when null. */
  showArea: (areaId: string | null) => Promise<boolean>;
  markSentToOutlook: (id: string) => Promise<boolean>;
  /** Marks many entries as sent, after a calendar file holding them was downloaded. */
  markManySentToOutlook: (ids: string[]) => Promise<boolean>;
  /** Puts a task on today's list, or takes it off. */
  setStarred: (id: string, starred: boolean) => Promise<boolean>;
  addStep: (taskId: string, title: string) => Promise<boolean>;
  setStepDone: (stepId: string, done: boolean) => Promise<boolean>;
  renameStep: (stepId: string, title: string) => Promise<boolean>;
  /** Moves a step up one place in its task. */
  moveStepUp: (stepId: string) => Promise<boolean>;
  deleteStep: (stepId: string) => Promise<boolean>;
  /** Sets the number a task counts toward; null stops counting and removes what was counted. */
  setCountTarget: (taskId: string, target: number | null) => Promise<boolean>;
  addCount: (taskId: string, amount: number) => Promise<boolean>;
  /** Removes the latest addition to a task's count. */
  undoCount: (taskId: string) => Promise<boolean>;
  /** Creates a tag, or returns the existing one with that name. */
  addTag: (name: string, color?: AreaColor, kind?: TagKind, areaId?: string | null) => Promise<Tag | null>;
  updateTag: (id: string, patch: Partial<Pick<Tag, "name" | "color" | "area_id">>) => Promise<boolean>;
  deleteTag: (id: string) => Promise<boolean>;
  /** Returns the saved line so photos can be attached to it, or null on failure. */
  addExpense: (input: ExpenseInput) => Promise<ExpenseLine | null>;
  updateExpense: (id: string, input: ExpenseInput) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;
  /** Moves several lines to one status at once (for example, after sending a claim). */
  setExpenseStatus: (ids: string[], status: ExpenseStatus) => Promise<boolean>;
  addCategory: (name: string) => Promise<boolean>;
  updateCategory: (id: string, name: string) => Promise<boolean>;
  deleteCategory: (id: string) => Promise<boolean>;
  setMileageRate: (rate: number | null) => Promise<boolean>;
  uploadPhoto: (expenseId: string, file: File) => Promise<boolean>;
  deletePhoto: (photo: ExpensePhoto) => Promise<boolean>;
  /** A link to view a stored photo, good for one hour; null if it can't be made. */
  photoUrl: (storagePath: string) => Promise<string | null>;
  /** Creates a repeating entry and its first occurrences. Appointments need `planned` for the time of day. */
  addRepeating: (input: CommitmentInput, rule: RepeatRule) => Promise<boolean>;
  /** Ends a repeating entry today and removes its untouched future occurrences. */
  stopRepeat: (repeatId: string) => Promise<boolean>;
  /** Adds events from a calendar file; ones already imported are skipped. Null on failure. */
  importEvents: (events: ImportedEvent[], areaId: string | null) => Promise<{ imported: number; skipped: number } | null>;
}

const Ctx = createContext<LedgerContext | null>(null);

export function useLedger(): LedgerContext {
  const value = useContext(Ctx);
  if (!value) throw new Error("useLedger must be used inside LedgerProvider");
  return value;
}

const EMPTY: Snapshot = {
  areas: [],
  commitments: [],
  blocks: [],
  tags: [],
  links: [],
  categories: [],
  expenses: [],
  photos: [],
  repeats: [],
  steps: [],
  counts: [],
  settings: { theme: "navy", hidden_area_ids: [], mileage_rate: null },
};

function readCache(): Snapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<Snapshot>) } : null;
  } catch {
    return null;
  }
}

function message(e: unknown): string {
  if (e && typeof e === "object" && "message" in e && typeof e.message === "string") return e.message;
  return "Something went wrong. Please try again.";
}

/** Throws the Supabase error, if any, and returns the data. */
function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

interface Page {
  data: unknown;
  error: { message: string } | null;
}

/** Reads every row of a query, a page at a time. `build` must return a fresh, ordered query each call. */
async function fetchAll<T>(build: () => { range: (from: number, to: number) => PromiseLike<Page> }): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = unwrap(await build().range(from, from + PAGE - 1)) as T[];
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

interface Generated {
  commitments: Commitment[];
  blocks: TimeBlock[];
  links: TagLink[];
  repeat: Repeat;
}

/**
 * Creates the occurrences of a repeating entry that are due but not yet made,
 * as far ahead as its horizon. Safe to run from two devices at once: the
 * database allows one occurrence per rule per date.
 */
async function generateOccurrences(repeat: Repeat, today: string, knownTagIds: Set<string>): Promise<Generated> {
  const from = repeat.generated_through ? addDays(repeat.generated_through, 1) : repeat.starts_on;
  const to = addDays(today, horizonDays(repeat.frequency));
  const empty: Generated = { commitments: [], blocks: [], links: [], repeat };
  if (from > to) return empty;
  const dates = occurrences(repeat, from, to);
  let commitments: Commitment[] = [];
  let blocks: TimeBlock[] = [];
  let links: TagLink[] = [];

  if (dates.length > 0) {
    commitments = unwrap(
      await supabase
        .from("commitments")
        .upsert(
          dates.map((day) => ({
            kind: repeat.kind,
            title: repeat.title,
            area_id: repeat.area_id,
            person: repeat.person,
            location: repeat.location,
            notes: repeat.notes,
            priority_flag: repeat.priority_flag,
            delegated_to: repeat.delegated_to,
            due_date: repeat.kind === "appointment" && repeat.start_time ? null : day,
            repeat_id: repeat.id,
            repeat_on: day,
          })),
          { onConflict: "repeat_id,repeat_on", ignoreDuplicates: true },
        )
        .select(COMMITMENT_COLS),
    ) as Commitment[];

    try {
      if (repeat.kind === "appointment" && repeat.start_time && repeat.end_time && commitments.length > 0) {
        blocks = unwrap(
          await supabase
            .from("time_blocks")
            .insert(
              commitments.map((c) => ({
                commitment_id: c.id,
                kind: "planned",
                // Built from the local date and clock time, so it stays at the same hour across daylight-saving changes.
                starts_at: combine(c.repeat_on as string, (repeat.start_time as string).slice(0, 5)).toISOString(),
                ends_at: combine(c.repeat_on as string, (repeat.end_time as string).slice(0, 5)).toISOString(),
              })),
            )
            .select(BLOCK_COLS),
        ) as TimeBlock[];
      }
      const tagIds = repeat.tag_ids.filter((id) => knownTagIds.has(id));
      if (tagIds.length > 0 && commitments.length > 0) {
        links = unwrap(
          await supabase
            .from("commitment_tags")
            .insert(commitments.flatMap((c) => tagIds.map((tag_id) => ({ commitment_id: c.id, tag_id }))))
            .select(LINK_COLS),
        ) as TagLink[];
      }
    } catch (e) {
      // Never leave an appointment behind without its time.
      if (commitments.length > 0) await supabase.from("commitments").delete().in("id", commitments.map((c) => c.id));
      throw e;
    }
  }

  const updated = unwrap(
    await supabase.from("repeats").update({ generated_through: to }).eq("id", repeat.id).select(REPEAT_COLS).single(),
  ) as Repeat;
  return { commitments, blocks, links, repeat: updated };
}

const blank = (s: string | null | undefined): string | null => {
  const t = (s ?? "").trim();
  return t === "" ? null : t;
};

/** The stored fields for an expense line. Status dates follow the status. */
function expenseRow(input: ExpenseInput, previous?: ExpenseLine) {
  const today = localDateStr();
  const status = input.paid_with === "org_card" ? null : input.status;
  return {
    spent_on: input.spent_on,
    payee: input.payee.trim(),
    category_id: input.category_id,
    area_id: input.area_id,
    commitment_id: input.commitment_id,
    paid_with: input.paid_with,
    amount_cents: input.amount_cents,
    miles: input.miles,
    rate_per_mile: input.rate_per_mile,
    note: blank(input.note),
    ...statusFields(status, previous, today),
  };
}

interface StatusFields {
  status: ExpenseStatus | null;
  submitted_on: string | null;
  reimbursed_on: string | null;
}

function statusFields(status: ExpenseStatus | null, previous: ExpenseLine | undefined, today: string): StatusFields {
  if (status === null || status === "to_submit") return { status, submitted_on: null, reimbursed_on: null };
  const submitted_on = previous?.submitted_on ?? today;
  if (status === "submitted") return { status, submitted_on, reimbursed_on: null };
  return { status, submitted_on, reimbursed_on: previous?.reimbursed_on ?? today };
}

function commitmentRow(input: CommitmentInput) {
  return {
    kind: input.kind,
    title: input.title.trim(),
    area_id: input.area_id,
    person: blank(input.person),
    location: blank(input.location),
    notes: blank(input.notes),
    due_date: input.due_date || null,
    priority_flag: input.priority_flag ?? null,
    delegated_to: input.priority_flag === "delegated" ? blank(input.delegated_to) : null,
    ...(input.starred_on !== undefined ? { starred_on: input.starred_on } : {}),
    ...(input.contact_type !== undefined ? { contact_type: input.contact_type, outcome: input.contact_type ? (input.outcome ?? null) : null } : {}),
  };
}

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Snapshot>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString();
    try {
      const sinceDay = localDateStr(new Date(Date.now() - HISTORY_DAYS * 86_400_000));
      const [a, loadedCommitments, loadedBlocks, t, loadedLinks, s, cat, expenses, photos, rep, steps, counts] = await Promise.all([
        supabase.from("areas").select(AREA_COLS).order("sort_order").order("name"),
        fetchAll<Commitment>(() =>
          supabase.from("commitments").select(COMMITMENT_COLS).or(`done.eq.false,updated_at.gte."${since}"`).order("id"),
        ),
        fetchAll<TimeBlock>(() => supabase.from("time_blocks").select(BLOCK_COLS).gte("starts_at", since).order("id")),
        supabase.from("tags").select(TAG_COLS).order("name"),
        fetchAll<TagLink>(() => supabase.from("commitment_tags").select(LINK_COLS).order("commitment_id").order("tag_id")),
        supabase.from("settings").select(SETTINGS_COLS).maybeSingle(),
        supabase.from("expense_categories").select(CATEGORY_COLS).order("sort_order").order("name"),
        // Everything still owed, plus the past 13 months.
        fetchAll<ExpenseLine>(() =>
          supabase.from("expense_lines").select(EXPENSE_COLS).or(`status.in.(to_submit,submitted),spent_on.gte.${sinceDay}`).order("id"),
        ),
        fetchAll<ExpensePhoto>(() => supabase.from("expense_photos").select(PHOTO_COLS).order("id")),
        supabase.from("repeats").select(REPEAT_COLS).order("created_at"),
        fetchAll<TaskStep>(() => supabase.from("task_steps").select(STEP_COLS).order("id")),
        fetchAll<TaskCount>(() => supabase.from("task_counts").select(COUNT_COLS).order("id")),
      ]);
      let commitments = loadedCommitments;
      let blocks = loadedBlocks;
      let links = loadedLinks;
      let repeats = unwrap(rep) as Repeat[];
      let areas = unwrap(a) as Area[];
      let categories = unwrap(cat) as ExpenseCategory[];
      const tags = unwrap(t) as Tag[];
      let settings = unwrap(s) as Settings | null;

      // First sign-in: create the starting areas and the settings row.
      if (areas.length === 0) {
        const seeded = await supabase
          .from("areas")
          .insert(DEFAULT_AREAS.map((area, i) => ({ ...area, sort_order: i })))
          .select(AREA_COLS);
        areas = unwrap(seeded) as Area[];
      }
      if (categories.length === 0) {
        const seeded = await supabase
          .from("expense_categories")
          .insert(DEFAULT_CATEGORIES.map((name, i) => ({ name, sort_order: i })))
          .select(CATEGORY_COLS);
        categories = unwrap(seeded) as ExpenseCategory[];
      }
      if (!settings) {
        const created = await supabase.from("settings").insert({}).select(SETTINGS_COLS).single();
        settings = unwrap(created) as Settings;
      }
      if (!isThemeName(settings.theme)) settings = { ...settings, theme: "navy" };

      // Top up repeating entries that are running short of future occurrences.
      const today = localDateStr();
      const knownTags = new Set(tags.map((tag) => tag.id));
      for (const repeat of repeats) {
        if (repeat.ends_on && repeat.ends_on < today) continue;
        const wanted = addDays(today, horizonDays(repeat.frequency) - 7);
        if (repeat.generated_through && repeat.generated_through >= wanted) continue;
        try {
          const made = await generateOccurrences(repeat, today, knownTags);
          commitments = [...commitments, ...made.commitments];
          blocks = [...blocks, ...made.blocks];
          links = [...links, ...made.links];
          repeats = repeats.map((r) => (r.id === made.repeat.id ? made.repeat : r));
        } catch {
          // A failed top-up is retried on the next load; what exists still shows.
        }
      }

      setData({ areas, commitments, blocks, tags, links, categories, expenses, photos, repeats, steps, counts, settings });
      setOffline(false);
    } catch (e) {
      const cached = readCache();
      if (cached) {
        setData(cached);
        setOffline(true);
      } else {
        setError(message(e));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Keep a copy on the device for reading when the server cannot be reached.
  useEffect(() => {
    if (loading || offline) return;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(data));
    } catch {
      /* storage full or unavailable: the app still works online */
    }
  }, [data, loading, offline]);

  useEffect(() => {
    if (!loading) applyTheme(data.settings.theme);
  }, [data.settings.theme, loading]);

  const value = useMemo<LedgerContext>(() => {
    /** Runs a write; on failure shows the message and reports false. */
    const run = async (work: () => Promise<void>): Promise<boolean> => {
      try {
        await work();
        return true;
      } catch (e) {
        setError(message(e));
        return false;
      }
    };

    const putCommitment = (row: Commitment) =>
      setData((d) => ({
        ...d,
        commitments: d.commitments.some((c) => c.id === row.id)
          ? d.commitments.map((c) => (c.id === row.id ? row : c))
          : [...d.commitments, row],
      }));
    const putBlock = (row: TimeBlock) =>
      setData((d) => ({
        ...d,
        blocks: d.blocks.some((b) => b.id === row.id)
          ? d.blocks.map((b) => (b.id === row.id ? row : b))
          : [...d.blocks, row],
      }));

    const insertBlock = async (commitmentId: string, kind: TimeBlock["kind"], start: Date, end: Date | null) => {
      const row = unwrap(
        await supabase
          .from("time_blocks")
          .insert({
            commitment_id: commitmentId,
            kind,
            starts_at: start.toISOString(),
            ends_at: end ? end.toISOString() : null,
          })
          .select(BLOCK_COLS)
          .single(),
      ) as TimeBlock;
      putBlock(row);
      return row;
    };

    const closeBlock = async (block: TimeBlock, end: Date) => {
      // A block must be longer than zero; a mis-tap still records one second.
      const minEnd = new Date(new Date(block.starts_at).getTime() + 1000);
      const row = unwrap(
        await supabase
          .from("time_blocks")
          .update({ ends_at: (end > minEnd ? end : minEnd).toISOString() })
          .eq("id", block.id)
          .select(BLOCK_COLS)
          .single(),
      ) as TimeBlock;
      putBlock(row);
    };

    /** Makes a commitment's tags exactly `tagIds`, adding and removing only what changed. */
    const syncTags = async (commitmentId: string, tagIds: string[]) => {
      const current = data.links.filter((l) => l.commitment_id === commitmentId).map((l) => l.tag_id);
      const added = tagIds.filter((id) => !current.includes(id));
      const removed = current.filter((id) => !tagIds.includes(id));
      if (removed.length > 0) {
        unwrap(await supabase.from("commitment_tags").delete().eq("commitment_id", commitmentId).in("tag_id", removed).select(LINK_COLS));
      }
      if (added.length > 0) {
        unwrap(
          await supabase
            .from("commitment_tags")
            .insert(added.map((tag_id) => ({ commitment_id: commitmentId, tag_id })))
            .select(LINK_COLS),
        );
      }
      if (added.length + removed.length > 0) {
        setData((d) => ({
          ...d,
          links: [
            ...d.links.filter((l) => l.commitment_id !== commitmentId || !removed.includes(l.tag_id)),
            ...added.map((tag_id) => ({ commitment_id: commitmentId, tag_id })),
          ],
        }));
      }
    };

    const patchCommitment = async (id: string, patch: Partial<Pick<Commitment, "starred_on" | "count_target">>) =>
      putCommitment(unwrap(await supabase.from("commitments").update(patch).eq("id", id).select(COMMITMENT_COLS).single()) as Commitment);

    const patchStep = async (id: string, patch: Partial<Pick<TaskStep, "title" | "sort_order" | "done_at">>) => {
      const row = unwrap(await supabase.from("task_steps").update(patch).eq("id", id).select(STEP_COLS).single()) as TaskStep;
      setData((d) => ({ ...d, steps: d.steps.map((s) => (s.id === id ? row : s)) }));
    };

    const saveSettings = async (patch: Partial<Settings>) => {
      const row = unwrap(
        await supabase
          .from("settings")
          .upsert({ ...data.settings, ...patch })
          .select(SETTINGS_COLS)
          .single(),
      ) as Settings;
      setData((d) => ({ ...d, settings: row }));
    };

    const focusAreaId = focusedArea(data.areas, data.settings.hidden_area_ids);
    return {
      ...data,
      blocks: currentBlocks(data.commitments, data.blocks),
      focusAreaId,
      defaultAreaId: focusAreaId ?? data.areas[0]?.id ?? null,
      visible: focusAreaId === null ? data.commitments : data.commitments.filter((c) => c.area_id === focusAreaId),
      loading,
      offline,
      error,
      clearError: () => setError(null),
      reload,

      addCommitment: (input) =>
        run(async () => {
          const isLog = input.kind === "log";
          const row = unwrap(
            await supabase
              .from("commitments")
              .insert({
                ...commitmentRow(input),
                done: isLog,
                done_at: isLog ? new Date().toISOString() : null,
              })
              .select(COMMITMENT_COLS)
              .single(),
          ) as Commitment;
          try {
            if (input.planned) await insertBlock(row.id, "planned", input.planned.start, input.planned.end);
            if (input.actual) await insertBlock(row.id, "actual", input.actual.start, input.actual.end);
            if (input.tag_ids && input.tag_ids.length > 0) await syncTags(row.id, input.tag_ids);
          } catch (e) {
            // Never leave an appointment or log behind without its time.
            await supabase.from("commitments").delete().eq("id", row.id);
            throw e;
          }
          putCommitment(row);
        }),

      updateCommitment: (id, input) =>
        run(async () => {
          const row = unwrap(
            await supabase.from("commitments").update(commitmentRow(input)).eq("id", id).select(COMMITMENT_COLS).single(),
          ) as Commitment;
          putCommitment(row);
          if (input.tag_ids) await syncTags(id, input.tag_ids);
          // A timed appointment turned into an all-day one gives up its time.
          if (input.kind === "appointment" && input.due_date && !input.planned && blocksOf(data.blocks, id, "planned").length > 0) {
            unwrap(await supabase.from("time_blocks").delete().eq("commitment_id", id).eq("kind", "planned").select("id"));
            setData((d) => ({ ...d, blocks: d.blocks.filter((b) => b.commitment_id !== id || b.kind !== "planned") }));
          }
          if (input.planned) {
            const existing = blocksOf(data.blocks, id, "planned")[0];
            if (existing) {
              const updated = unwrap(
                await supabase
                  .from("time_blocks")
                  .update({ starts_at: input.planned.start.toISOString(), ends_at: input.planned.end.toISOString() })
                  .eq("id", existing.id)
                  .select(BLOCK_COLS)
                  .single(),
              ) as TimeBlock;
              putBlock(updated);
            } else {
              await insertBlock(id, "planned", input.planned.start, input.planned.end);
            }
          }
        }),

      deleteCommitment: (id) =>
        run(async () => {
          unwrap(await supabase.from("commitments").delete().eq("id", id).select("id"));
          setData((d) => ({
            ...d,
            commitments: d.commitments.filter((c) => c.id !== id),
            blocks: d.blocks.filter((b) => b.commitment_id !== id),
            links: d.links.filter((l) => l.commitment_id !== id),
            steps: d.steps.filter((s) => s.commitment_id !== id),
            counts: d.counts.filter((c) => c.commitment_id !== id),
            // Its expenses stay in the journal, no longer linked.
            expenses: d.expenses.map((e) => (e.commitment_id === id ? { ...e, commitment_id: null } : e)),
          }));
        }),

      setDone: (id, done) =>
        run(async () => {
          const commitment = data.commitments.find((c) => c.id === id);
          if (!commitment) return;
          if (done) {
            const running = runningBlock(data.blocks);
            if (running && running.commitment_id === id) await closeBlock(running, new Date());
            // Completing an appointment posts its plan as the time spent,
            // unless time was already recorded. It stays adjustable.
            const actual = blocksOf(data.blocks, id, "actual");
            if (commitment.kind === "appointment" && actual.length === 0) {
              for (const p of blocksOf(data.blocks, id, "planned")) {
                await insertBlock(id, "actual", new Date(p.starts_at), new Date(p.ends_at as string));
              }
            }
          }
          const row = unwrap(
            await supabase
              .from("commitments")
              .update({ done, done_at: done ? new Date().toISOString() : null })
              .eq("id", id)
              .select(COMMITMENT_COLS)
              .single(),
          ) as Commitment;
          putCommitment(row);
        }),

      startTimer: (commitmentId) =>
        run(async () => {
          const now = new Date();
          const running = runningBlock(data.blocks);
          if (running) {
            if (running.commitment_id === commitmentId) return;
            await closeBlock(running, now);
          }
          await insertBlock(commitmentId, "actual", now, null);
        }),

      stopTimer: () =>
        run(async () => {
          const running = runningBlock(data.blocks);
          if (running) await closeBlock(running, new Date());
        }),

      addActual: (commitmentId, span) =>
        run(async () => {
          await insertBlock(commitmentId, "actual", span.start, span.end);
        }),

      bookTime: (taskId, span) =>
        run(async () => {
          await insertBlock(taskId, "planned", span.start, span.end);
        }),

      updateBlock: (blockId, span) =>
        run(async () => {
          putBlock(
            unwrap(
              await supabase
                .from("time_blocks")
                .update({ starts_at: span.start.toISOString(), ends_at: span.end.toISOString() })
                .eq("id", blockId)
                .select(BLOCK_COLS)
                .single(),
            ) as TimeBlock,
          );
        }),

      deleteBlock: (blockId) =>
        run(async () => {
          unwrap(await supabase.from("time_blocks").delete().eq("id", blockId).select("id"));
          setData((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== blockId) }));
        }),

      addArea: (name, color) =>
        run(async () => {
          const row = unwrap(
            await supabase
              .from("areas")
              .insert({ name: name.trim(), color, sort_order: data.areas.length })
              .select(AREA_COLS)
              .single(),
          ) as Area;
          setData((d) => ({ ...d, areas: [...d.areas, row] }));
        }),

      updateArea: (id, patch) =>
        run(async () => {
          const row = unwrap(await supabase.from("areas").update(patch).eq("id", id).select(AREA_COLS).single()) as Area;
          setData((d) => ({ ...d, areas: d.areas.map((a) => (a.id === id ? row : a)) }));
        }),

      deleteArea: (id) =>
        run(async () => {
          unwrap(await supabase.from("areas").delete().eq("id", id).select("id"));
          setData((d) => ({
            ...d,
            areas: d.areas.filter((a) => a.id !== id),
            commitments: d.commitments.map((c) => (c.area_id === id ? { ...c, area_id: null } : c)),
            expenses: d.expenses.map((e) => (e.area_id === id ? { ...e, area_id: null } : e)),
          }));
        }),

      setTheme: (theme) => {
        applyTheme(theme);
        setData((d) => ({ ...d, settings: { ...d.settings, theme } }));
        return run(() => saveSettings({ theme }));
      },

      showArea: (areaId) => {
        const next = hiddenFor(data.areas, areaId);
        setData((d) => ({ ...d, settings: { ...d.settings, hidden_area_ids: next } }));
        return run(() => saveSettings({ hidden_area_ids: next }));
      },

      markManySentToOutlook: (ids) =>
        run(async () => {
          const now = new Date().toISOString();
          for (let i = 0; i < ids.length; i += 200) {
            const rows = unwrap(await supabase.from("commitments").update({ sent_to_outlook_at: now }).in("id", ids.slice(i, i + 200)).select(COMMITMENT_COLS)) as Commitment[];
            rows.forEach(putCommitment);
          }
        }),

      markSentToOutlook: (id) =>
        run(async () => {
          const row = unwrap(
            await supabase
              .from("commitments")
              .update({ sent_to_outlook_at: new Date().toISOString() })
              .eq("id", id)
              .select(COMMITMENT_COLS)
              .single(),
          ) as Commitment;
          putCommitment(row);
        }),

      setStarred: (id, starred) => run(() => patchCommitment(id, { starred_on: starred ? localDateStr() : null })),

      addStep: (taskId, title) =>
        run(async () => {
          const last = stepsOf(data.steps, taskId).pop();
          const row = unwrap(
            await supabase
              .from("task_steps")
              .insert({ commitment_id: taskId, title: title.trim(), sort_order: last ? last.sort_order + 1 : 0 })
              .select(STEP_COLS)
              .single(),
          ) as TaskStep;
          setData((d) => ({ ...d, steps: [...d.steps, row] }));
        }),

      setStepDone: (stepId, done) => run(() => patchStep(stepId, { done_at: done ? new Date().toISOString() : null })),

      renameStep: (stepId, title) => run(() => patchStep(stepId, { title: title.trim() })),

      moveStepUp: (stepId) =>
        run(async () => {
          const step = data.steps.find((s) => s.id === stepId);
          if (!step) return;
          const order = stepsOf(data.steps, step.commitment_id);
          const at = order.findIndex((s) => s.id === stepId);
          if (at < 1) return;
          [order[at - 1], order[at]] = [order[at], order[at - 1]];
          // Number the steps by their new places; only the ones that changed are written.
          for (const [i, s] of order.entries()) if (s.sort_order !== i) await patchStep(s.id, { sort_order: i });
        }),

      deleteStep: (stepId) =>
        run(async () => {
          unwrap(await supabase.from("task_steps").delete().eq("id", stepId).select("id"));
          setData((d) => ({ ...d, steps: d.steps.filter((s) => s.id !== stepId) }));
        }),

      setCountTarget: (taskId, target) =>
        run(async () => {
          if (target === null) {
            unwrap(await supabase.from("task_counts").delete().eq("commitment_id", taskId).select("id"));
            setData((d) => ({ ...d, counts: d.counts.filter((c) => c.commitment_id !== taskId) }));
          }
          await patchCommitment(taskId, { count_target: target });
        }),

      addCount: (taskId, amount) =>
        run(async () => {
          const row = unwrap(await supabase.from("task_counts").insert({ commitment_id: taskId, amount }).select(COUNT_COLS).single()) as TaskCount;
          setData((d) => ({ ...d, counts: [...d.counts, row] }));
        }),

      undoCount: (taskId) =>
        run(async () => {
          const last = countsOf(data.counts, taskId).pop();
          if (!last) return;
          unwrap(await supabase.from("task_counts").delete().eq("id", last.id).select("id"));
          setData((d) => ({ ...d, counts: d.counts.filter((c) => c.id !== last.id) }));
        }),

      addTag: async (name, color = "sky", kind = "tag", areaId = null) => {
        const clean = name.trim();
        if (!clean) return null;
        const existing = data.tags.find((t) => t.name.toLowerCase() === clean.toLowerCase());
        if (existing) return existing;
        try {
          const row = unwrap(await supabase.from("tags").insert({ name: clean, color, kind, area_id: kind === "subcategory" ? areaId : null }).select(TAG_COLS).single()) as Tag;
          setData((d) => ({ ...d, tags: [...d.tags, row].sort((a, b) => a.name.localeCompare(b.name)) }));
          return row;
        } catch (e) {
          setError(message(e));
          return null;
        }
      },

      updateTag: (id, patch) =>
        run(async () => {
          const row = unwrap(await supabase.from("tags").update(patch).eq("id", id).select(TAG_COLS).single()) as Tag;
          setData((d) => ({ ...d, tags: d.tags.map((t) => (t.id === id ? row : t)) }));
        }),

      deleteTag: (id) =>
        run(async () => {
          unwrap(await supabase.from("tags").delete().eq("id", id).select("id"));
          setData((d) => ({ ...d, tags: d.tags.filter((t) => t.id !== id), links: d.links.filter((l) => l.tag_id !== id) }));
        }),

      addExpense: async (input) => {
        try {
          const row = unwrap(await supabase.from("expense_lines").insert(expenseRow(input)).select(EXPENSE_COLS).single()) as ExpenseLine;
          setData((d) => ({ ...d, expenses: [...d.expenses, row] }));
          return row;
        } catch (e) {
          setError(message(e));
          return null;
        }
      },

      updateExpense: (id, input) =>
        run(async () => {
          const previous = data.expenses.find((e) => e.id === id);
          const row = unwrap(
            await supabase.from("expense_lines").update(expenseRow(input, previous)).eq("id", id).select(EXPENSE_COLS).single(),
          ) as ExpenseLine;
          setData((d) => ({ ...d, expenses: d.expenses.map((e) => (e.id === id ? row : e)) }));
        }),

      deleteExpense: (id) =>
        run(async () => {
          // Remove the stored files first; the photo rows go with the line.
          const paths = data.photos.filter((p) => p.expense_id === id).map((p) => p.storage_path);
          if (paths.length > 0) {
            const removed = await supabase.storage.from(PHOTO_BUCKET).remove(paths);
            if (removed.error) throw new Error(removed.error.message);
          }
          unwrap(await supabase.from("expense_lines").delete().eq("id", id).select("id"));
          setData((d) => ({
            ...d,
            expenses: d.expenses.filter((e) => e.id !== id),
            photos: d.photos.filter((p) => p.expense_id !== id),
          }));
        }),

      setExpenseStatus: (ids, status) =>
        run(async () => {
          const today = localDateStr();
          const updated: ExpenseLine[] = [];
          for (const id of ids) {
            const previous = data.expenses.find((e) => e.id === id);
            if (!previous || previous.paid_with === "org_card") continue;
            updated.push(
              unwrap(
                await supabase.from("expense_lines").update(statusFields(status, previous, today)).eq("id", id).select(EXPENSE_COLS).single(),
              ) as ExpenseLine,
            );
          }
          const byId = new Map(updated.map((e) => [e.id, e]));
          setData((d) => ({ ...d, expenses: d.expenses.map((e) => byId.get(e.id) ?? e) }));
        }),

      addCategory: (name) =>
        run(async () => {
          const row = unwrap(
            await supabase
              .from("expense_categories")
              .insert({ name: name.trim(), sort_order: data.categories.length })
              .select(CATEGORY_COLS)
              .single(),
          ) as ExpenseCategory;
          setData((d) => ({ ...d, categories: [...d.categories, row] }));
        }),

      updateCategory: (id, name) =>
        run(async () => {
          const row = unwrap(
            await supabase.from("expense_categories").update({ name: name.trim() }).eq("id", id).select(CATEGORY_COLS).single(),
          ) as ExpenseCategory;
          setData((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? row : c)) }));
        }),

      deleteCategory: (id) =>
        run(async () => {
          unwrap(await supabase.from("expense_categories").delete().eq("id", id).select("id"));
          setData((d) => ({
            ...d,
            categories: d.categories.filter((c) => c.id !== id),
            expenses: d.expenses.map((e) => (e.category_id === id ? { ...e, category_id: null } : e)),
          }));
        }),

      setMileageRate: (rate) => {
        setData((d) => ({ ...d, settings: { ...d.settings, mileage_rate: rate } }));
        return run(() => saveSettings({ mileage_rate: rate }));
      },

      uploadPhoto: (expenseId, file) =>
        run(async () => {
          const problem = photoProblem(file);
          if (problem) throw new Error(problem);
          const prepared = await preparePhoto(file);
          if (prepared.blob.size > MAX_PHOTO_BYTES) throw new Error("That file is over 5 MB. Try a smaller photo.");
          const userId = (await supabase.auth.getSession()).data.session?.user.id;
          if (!userId) throw new Error("Please sign in again.");
          const path = `${userId}/${expenseId}/${crypto.randomUUID()}.${prepared.extension}`;
          const stored = await supabase.storage.from(PHOTO_BUCKET).upload(path, prepared.blob, { contentType: prepared.mimeType });
          if (stored.error) throw new Error(stored.error.message);
          try {
            const row = unwrap(
              await supabase
                .from("expense_photos")
                .insert({
                  expense_id: expenseId,
                  storage_path: path,
                  file_name: file.name || `photo.${prepared.extension}`,
                  mime_type: prepared.mimeType,
                  size_bytes: prepared.blob.size,
                })
                .select(PHOTO_COLS)
                .single(),
            ) as ExpensePhoto;
            setData((d) => ({ ...d, photos: [...d.photos, row] }));
          } catch (e) {
            // Never leave a file behind with no record pointing at it.
            await supabase.storage.from(PHOTO_BUCKET).remove([path]);
            throw e;
          }
        }),

      deletePhoto: (photo) =>
        run(async () => {
          const removed = await supabase.storage.from(PHOTO_BUCKET).remove([photo.storage_path]);
          if (removed.error) throw new Error(removed.error.message);
          unwrap(await supabase.from("expense_photos").delete().eq("id", photo.id).select("id"));
          setData((d) => ({ ...d, photos: d.photos.filter((p) => p.id !== photo.id) }));
        }),

      photoUrl: async (storagePath) => {
        const signed = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(storagePath, 3600);
        return signed.error ? null : signed.data.signedUrl;
      },

      addRepeating: (input, rule) =>
        run(async () => {
          if (input.kind === "log") throw new Error("A time log can't repeat.");
          if (input.kind === "appointment" && !input.planned && !input.due_date) throw new Error("A repeating appointment needs a date.");
          const fields = commitmentRow(input);
          const repeat = unwrap(
            await supabase
              .from("repeats")
              .insert({
                kind: input.kind,
                title: fields.title,
                area_id: fields.area_id,
                person: fields.person,
                location: fields.location,
                notes: fields.notes,
                priority_flag: fields.priority_flag,
                delegated_to: fields.delegated_to,
                tag_ids: input.tag_ids ?? [],
                start_time: input.planned ? hhmm(input.planned.start) : null,
                end_time: input.planned ? hhmm(input.planned.end) : null,
                frequency: rule.frequency,
                every: rule.every,
                starts_on: rule.starts_on,
                ends_on: rule.ends_on,
              })
              .select(REPEAT_COLS)
              .single(),
          ) as Repeat;
          let made: Generated;
          try {
            made = await generateOccurrences(repeat, localDateStr(), new Set(data.tags.map((tag) => tag.id)));
          } catch (e) {
            await supabase.from("repeats").delete().eq("id", repeat.id);
            throw e;
          }
          setData((d) => ({
            ...d,
            repeats: [...d.repeats, made.repeat],
            commitments: [...d.commitments, ...made.commitments],
            blocks: [...d.blocks, ...made.blocks],
            links: [...d.links, ...made.links],
          }));
        }),

      stopRepeat: (repeatId) =>
        run(async () => {
          const repeat = data.repeats.find((r) => r.id === repeatId);
          if (!repeat) return;
          const today = localDateStr();
          // Future occurrences nobody has touched: not done, no time recorded.
          const worked = new Set(data.blocks.filter((b) => b.kind === "actual").map((b) => b.commitment_id));
          const doomed = data.commitments
            .filter((c) => c.repeat_id === repeatId && (c.repeat_on ?? "") > today && !c.done && !worked.has(c.id))
            .map((c) => c.id);
          if (doomed.length > 0) unwrap(await supabase.from("commitments").delete().in("id", doomed).select("id"));
          let ended: Repeat | null = null;
          if (repeat.starts_on > today) {
            unwrap(await supabase.from("repeats").delete().eq("id", repeatId).select("id"));
          } else {
            ended = unwrap(
              await supabase.from("repeats").update({ ends_on: today, generated_through: today }).eq("id", repeatId).select(REPEAT_COLS).single(),
            ) as Repeat;
          }
          const gone = new Set(doomed);
          setData((d) => ({
            ...d,
            repeats: ended ? d.repeats.map((r) => (r.id === repeatId ? (ended as Repeat) : r)) : d.repeats.filter((r) => r.id !== repeatId),
            commitments: d.commitments
              .filter((c) => !gone.has(c.id))
              .map((c) => (!ended && c.repeat_id === repeatId ? { ...c, repeat_id: null } : c)),
            blocks: d.blocks.filter((b) => !gone.has(b.commitment_id)),
            links: d.links.filter((l) => !gone.has(l.commitment_id)),
            steps: d.steps.filter((s) => !gone.has(s.commitment_id)),
            counts: d.counts.filter((c) => !gone.has(c.commitment_id)),
          }));
        }),

      importEvents: async (events, areaId) => {
        try {
          const now = new Date().toISOString();
          const rows = events.map((e) => {
            const extra = [
              e.lastDay ? `Through ${e.lastDay}.` : "",
              e.repeats ? "Repeats in Outlook; only this first occurrence was imported." : "",
            ].filter(Boolean);
            return {
              kind: e.allDay ? "milestone" : "appointment",
              title: e.title,
              area_id: areaId,
              location: blank(e.location),
              notes: blank([e.description, ...extra].filter(Boolean).join("\n\n")),
              due_date: e.allDay ? e.day : null,
              external_uid: e.uid,
              // It came from Outlook, so it is already there.
              sent_to_outlook_at: now,
            };
          });
          const inserted = unwrap(
            await supabase
              .from("commitments")
              .upsert(rows, { onConflict: "user_id,external_uid", ignoreDuplicates: true })
              .select(COMMITMENT_COLS),
          ) as Commitment[];
          const byUid = new Map(events.map((e) => [e.uid, e]));
          const timed = inserted.filter((c) => c.kind === "appointment");
          let blocks: TimeBlock[] = [];
          if (timed.length > 0) {
            try {
              blocks = unwrap(
                await supabase
                  .from("time_blocks")
                  .insert(
                    timed.map((c) => {
                      const e = byUid.get(c.external_uid as string) as ImportedEvent;
                      return { commitment_id: c.id, kind: "planned", starts_at: (e.start as Date).toISOString(), ends_at: (e.end as Date).toISOString() };
                    }),
                  )
                  .select(BLOCK_COLS),
              ) as TimeBlock[];
            } catch (e) {
              await supabase.from("commitments").delete().in("id", inserted.map((c) => c.id));
              throw e;
            }
          }
          setData((d) => ({ ...d, commitments: [...d.commitments, ...inserted], blocks: [...d.blocks, ...blocks] }));
          return { imported: inserted.length, skipped: events.length - inserted.length };
        } catch (e) {
          setError(message(e));
          return null;
        }
      },
    };
  }, [data, loading, offline, error, reload]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
