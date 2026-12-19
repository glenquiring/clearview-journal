// Path: src/lib/store.tsx   Change type: REPLACEMENT (Phase 3: expense lines, categories, photos, mileage rate)
// The one place that reads and writes the ledger. Views never talk to
// Supabase directly and never keep their own copy of ledger data.

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { localDateStr } from "./dates";
import { blocksOf, runningBlock } from "./ledger";
import { MAX_PHOTO_BYTES, photoProblem, preparePhoto } from "./photo";
import { supabase } from "./supabase";
import { applyTheme, isThemeName } from "./themes";
import {
  Area, AreaColor, Commitment, CommitmentKind, ExpenseCategory, ExpenseLine, ExpensePhoto, ExpenseStatus, PaidWith,
  PriorityFlag, Settings, Tag, TagLink, ThemeName, TimeBlock,
} from "./types";

const AREA_COLS = "id,name,color,sort_order";
const COMMITMENT_COLS =
  "id,kind,title,area_id,person,location,notes,due_date,priority_flag,delegated_to,done,done_at,sent_to_outlook_at,created_at,updated_at";
const BLOCK_COLS = "id,commitment_id,kind,starts_at,ends_at";
const TAG_COLS = "id,name,color";
const LINK_COLS = "commitment_id,tag_id";
const SETTINGS_COLS = "theme,hidden_area_ids,mileage_rate";
const CATEGORY_COLS = "id,name,sort_order";
const EXPENSE_COLS =
  "id,spent_on,payee,category_id,area_id,commitment_id,paid_with,amount_cents,miles,rate_per_mile,total_cents,status,submitted_on,reimbursed_on,note";
const PHOTO_COLS = "id,expense_id,storage_path,file_name,mime_type,size_bytes";
const PHOTO_BUCKET = "expense-photos";
const CACHE_KEY = "cj_cache_v3";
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
  settings: Settings;
}

interface LedgerContext extends Snapshot {
  loading: boolean;
  /** True when showing the last copy saved on this device because the server could not be reached. */
  offline: boolean;
  error: string | null;
  /** Commitments in areas that are not hidden. Views read this, not `commitments`. */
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
  addArea: (name: string, color: AreaColor) => Promise<boolean>;
  updateArea: (id: string, patch: Partial<Pick<Area, "name" | "color">>) => Promise<boolean>;
  deleteArea: (id: string) => Promise<boolean>;
  setTheme: (theme: ThemeName) => Promise<boolean>;
  toggleAreaHidden: (areaId: string) => Promise<boolean>;
  markSentToOutlook: (id: string) => Promise<boolean>;
  /** Creates a tag, or returns the existing one with that name. */
  addTag: (name: string, color?: AreaColor) => Promise<Tag | null>;
  updateTag: (id: string, patch: Partial<Pick<Tag, "name" | "color">>) => Promise<boolean>;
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
  settings: { theme: "navy", hidden_area_ids: [], mileage_rate: null },
};

function readCache(): Snapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Snapshot) : null;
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
      const [a, commitments, blocks, t, links, s, cat, expenses, photos] = await Promise.all([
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
      ]);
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

      setData({ areas, commitments, blocks, tags, links, categories, expenses, photos, settings });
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

    return {
      ...data,
      visible: data.commitments.filter((c) => !c.area_id || !data.settings.hidden_area_ids.includes(c.area_id)),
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

      toggleAreaHidden: (areaId) => {
        const hidden = data.settings.hidden_area_ids;
        const next = hidden.includes(areaId) ? hidden.filter((x) => x !== areaId) : [...hidden, areaId];
        setData((d) => ({ ...d, settings: { ...d.settings, hidden_area_ids: next } }));
        return run(() => saveSettings({ hidden_area_ids: next }));
      },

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

      addTag: async (name, color = "sky") => {
        const clean = name.trim();
        if (!clean) return null;
        const existing = data.tags.find((t) => t.name.toLowerCase() === clean.toLowerCase());
        if (existing) return existing;
        try {
          const row = unwrap(await supabase.from("tags").insert({ name: clean, color }).select(TAG_COLS).single()) as Tag;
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
    };
  }, [data, loading, offline, error, reload]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
