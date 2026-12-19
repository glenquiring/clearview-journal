// Path: src/lib/capture.ts   Change type: NEW
// Claude capture: asks the "capture" function to sort dictated text or read a
// photo of a paper receipt, then checks every value that comes back. Nothing
// here saves anything; the screens show proposals and the user confirms them.

import { parseLocalDate, localDateStr } from "./dates";
import { supabase } from "./supabase";
import { Area, CommitmentKind, ExpenseCategory, FLAG_ORDER, PriorityFlag } from "./types";

export interface CommitmentProposal {
  type: "commitment";
  kind: Exclude<CommitmentKind, "log">;
  title: string;
  /** Appointment day, task due date or milestone date. */
  day: string | null;
  start: string | null;
  end: string | null;
  person: string | null;
  location: string | null;
  areaId: string | null;
  flag: PriorityFlag | null;
}

export interface ExpenseProposal {
  type: "expense";
  payee: string;
  day: string | null;
  /** One of these is set. */
  amountCents: number | null;
  miles: number | null;
  categoryId: string | null;
  areaId: string | null;
}

export type Proposal = CommitmentProposal | ExpenseProposal;

export interface VisitNotes {
  summary: string;
  nextSteps: { title: string; dueDate: string | null }[];
}

export interface ReceiptReading {
  payee: string;
  day: string | null;
  amountCents: number | null;
  categoryId: string | null;
}

interface Context {
  areas: Area[];
  categories: ExpenseCategory[];
}

const str = (v: unknown, max = 200): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, max) : null);

/** A real calendar date in YYYY-MM-DD, else null. */
export function validDay(v: unknown): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  return localDateStr(parseLocalDate(v)) === v ? v : null;
}

/** A clock time as HH:MM, else null. Accepts H:MM. */
export function validTime(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

function plusOneHour(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return h >= 23 ? "23:59" : `${String(h + 1).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

const cents = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1_000_000 ? Math.round(v * 100) : null);
const byName = <T extends { id: string; name: string }>(list: T[], v: unknown): string | null =>
  typeof v === "string" ? (list.find((x) => x.name.toLowerCase() === v.trim().toLowerCase())?.id ?? null) : null;

/**
 * Turns Claude's raw items into proposals the journal can save. Anything
 * unusable is dropped; an appointment with no time becomes a task on that day,
 * and a milestone with no date becomes a task.
 */
export function normalizeItems(raw: unknown, ctx: Context): Proposal[] {
  const items = (raw as { items?: unknown })?.items;
  if (!Array.isArray(items)) return [];
  const proposals: Proposal[] = [];
  for (const item of items.slice(0, 40)) {
    if (typeof item !== "object" || item === null) continue;
    const it = item as Record<string, unknown>;
    const title = str(it.title);
    if (!title) continue;
    const day = validDay(it.date);
    const areaId = byName(ctx.areas, it.area);

    if (it.kind === "expense" || it.kind === "mileage") {
      const amountCents = it.kind === "expense" ? cents(it.amount) : null;
      const miles = it.kind === "mileage" && typeof it.miles === "number" && it.miles > 0 && it.miles < 100_000 ? Math.round(it.miles * 10) / 10 : null;
      if (amountCents === null && miles === null) continue;
      const mileage = ctx.categories.find((c) => c.name.toLowerCase() === "mileage")?.id ?? null;
      proposals.push({ type: "expense", payee: title, day, amountCents, miles, categoryId: byName(ctx.categories, it.category) ?? (miles ? mileage : null), areaId });
      continue;
    }

    const start = validTime(it.start_time);
    let kind: CommitmentProposal["kind"] = it.kind === "appointment" || it.kind === "milestone" ? it.kind : "task";
    if (kind === "appointment" && (!day || !start)) kind = "task";
    if (kind === "milestone" && !day) kind = "task";
    const endRaw = validTime(it.end_time);
    proposals.push({
      type: "commitment",
      kind,
      title,
      day,
      start: kind === "appointment" ? start : null,
      end: kind === "appointment" && start ? (endRaw && endRaw > start ? endRaw : plusOneHour(start)) : null,
      person: str(it.person),
      location: str(it.location),
      areaId,
      flag: kind === "task" && FLAG_ORDER.includes(it.priority as PriorityFlag) ? (it.priority as PriorityFlag) : null,
    });
  }
  // A hard deadline needs a date; without one the flag is dropped rather than guessed.
  return proposals.map((p) => (p.type === "commitment" && p.flag === "hard_deadline" && !p.day ? { ...p, flag: null } : p));
}

export function normalizeVisitNotes(raw: unknown): VisitNotes | null {
  const r = raw as { summary?: unknown; next_steps?: unknown };
  const summary = str(r?.summary, 2000);
  if (!summary) return null;
  const steps = Array.isArray(r.next_steps) ? r.next_steps : [];
  return {
    summary,
    nextSteps: steps
      .slice(0, 20)
      .map((s) => ({ title: str((s as Record<string, unknown>)?.title), dueDate: validDay((s as Record<string, unknown>)?.due_date) }))
      .filter((s): s is { title: string; dueDate: string | null } => s.title !== null),
  };
}

export function normalizeReceipt(raw: unknown, categories: ExpenseCategory[]): ReceiptReading | null {
  const r = raw as Record<string, unknown>;
  if (typeof r !== "object" || r === null) return null;
  const reading = { payee: str(r.payee) ?? "", day: validDay(r.date), amountCents: cents(r.amount), categoryId: byName(categories, r.category) };
  return reading.payee || reading.amountCents ? reading : null;
}

/** A sentence for the user when capture can't run, by cause. */
export function captureProblem(code: string): string {
  if (code === "not_configured" || code === "not_found") return "Claude capture isn't set up yet. The steps are in the README under Phase 6.";
  if (code === "not_allowed") return "This sign-in isn't allowed to use Claude capture.";
  if (code === "bad_image") return "That photo can't be read. Use a JPEG, PNG or WebP under about 3 MB.";
  if (code === "claude_failed" || code === "no_result") return "Claude couldn't sort that just now. Try again, or type it in.";
  return "Claude capture didn't respond. Check the connection and try again.";
}

type CaptureBody =
  | { mode: "entries" | "visit_notes"; text: string; areas: string[]; categories: string[] }
  | { mode: "receipt"; image: string; media_type: string; categories: string[] };

/** Calls the function. Returns the raw result, or throws an Error whose message is ready to show. */
export async function callCapture(body: CaptureBody): Promise<unknown> {
  const now = new Date();
  const { data, error } = await supabase.functions.invoke("capture", {
    body: { ...body, today: localDateStr(now), weekday: now.toLocaleDateString("en-US", { weekday: "long" }) },
  });
  if (error) {
    let code = "";
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === "function") {
      if (context.status === 404) code = "not_found";
      else code = String(((await context.json().catch(() => ({}))) as { error?: string }).error ?? "");
    }
    throw new Error(captureProblem(code));
  }
  return (data as { result?: unknown })?.result;
}

/** A file's bytes as base64, without the data-URL prefix. */
export function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("That file couldn't be read."));
    reader.readAsDataURL(blob);
  });
}
