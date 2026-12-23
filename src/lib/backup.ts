// Path: src/lib/backup.ts   Change type: NEW
// Backup: every row of every table to one file. Restore: replace the journal
// with a file's contents. Photo files themselves are not in the backup; the
// records that point at them are.

import { supabase } from "./supabase";

/** Tables in the order they must be restored: a table comes after the ones it points at. */
const TABLES = [
  "areas",
  "expense_categories",
  "tags",
  "repeats",
  "commitments",
  "time_blocks",
  "commitment_tags",
  "task_steps",
  "task_counts",
  "expense_lines",
  "expense_photos",
  "health_days",
  "health_measures",
  "health_heart_tests",
] as const;
type TableName = (typeof TABLES)[number];

/** Columns the database fills in itself and refuses to accept. */
const GENERATED: Partial<Record<TableName, string[]>> = { expense_lines: ["total_cents"] };
/** The column that is never null in each table, used to say "every row". */
const ANY_ROW: Record<TableName, string> = {
  areas: "id", expense_categories: "id", tags: "id", repeats: "id", commitments: "id", time_blocks: "id",
  commitment_tags: "commitment_id", task_steps: "id", task_counts: "id", expense_lines: "id", expense_photos: "id",
  health_days: "day", health_measures: "id", health_heart_tests: "id",
};
/** Tables whose rows the database removes along with their task, so clearing the tasks clears these too. */
const ON_TASKS: TableName[] = ["task_steps", "task_counts"];
const PAGE = 1000;
const CHUNK = 500;

type Row = Record<string, unknown>;

export interface BackupFile {
  app: "clearview-journal";
  version: 1;
  exported_at: string;
  tables: Record<TableName, Row[]>;
  settings: Row | null;
  /** Tables the file was made without, because it predates them. Restoring leaves those alone. */
  absent?: TableName[];
}

async function readAll(table: TableName): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = await supabase.from(table).select("*").order(ANY_ROW[table]).range(from, from + PAGE - 1);
    if (page.error) throw new Error(page.error.message);
    rows.push(...(page.data as Row[]));
    if (page.data.length < PAGE) return rows;
  }
}

/** Reads the whole journal from the server, including history not loaded on this device. */
export async function exportBackup(): Promise<BackupFile> {
  const tables = {} as Record<TableName, Row[]>;
  for (const table of TABLES) tables[table] = await readAll(table);
  const settings = await supabase.from("settings").select("*").maybeSingle();
  if (settings.error) throw new Error(settings.error.message);
  return { app: "clearview-journal", version: 1, exported_at: new Date().toISOString(), tables, settings: settings.data as Row | null };
}

export function countRows(backup: BackupFile): number {
  return TABLES.reduce((total, table) => total + backup.tables[table].length, 0);
}

/** Checks that text is a journal backup. Throws a plain-language error if not. */
export function parseBackup(text: string): BackupFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a journal backup.");
  }
  const file = parsed as Partial<BackupFile>;
  if (!file || file.app !== "clearview-journal" || typeof file.tables !== "object" || file.tables === null) {
    throw new Error("That file isn't a journal backup.");
  }
  if (file.version !== 1) throw new Error("That backup was made by a newer version of the journal.");
  const tables = {} as Record<TableName, Row[]>;
  const absent: TableName[] = [];
  for (const table of TABLES) {
    // A backup made before a table existed has no rows for it, and restoring must not empty that table.
    if (!(table in (file.tables as Record<string, unknown>))) absent.push(table);
    const rows = (file.tables as Record<string, unknown>)[table] ?? [];
    if (!Array.isArray(rows) || rows.some((r) => typeof r !== "object" || r === null)) {
      throw new Error(`That backup is damaged (${table}).`);
    }
    tables[table] = rows as Row[];
  }
  return { app: "clearview-journal", version: 1, exported_at: String(file.exported_at ?? ""), tables, settings: (file.settings as Row | null) ?? null, absent };
}

/** A row ready to insert: without its owner (the database sets that) or generated columns. */
export function cleanRow(table: TableName, row: Row): Row {
  const copy: Row = { ...row };
  delete copy.user_id;
  for (const column of GENERATED[table] ?? []) delete copy[column];
  return copy;
}

/**
 * Replaces everything in the journal with the backup's contents.
 * Not all-or-nothing: if it stops part way, run it again with the same file.
 */
export async function restoreBackup(backup: BackupFile, onStep: (message: string) => void): Promise<void> {
  const kept = new Set(backup.absent ?? []);
  // A backup from before steps existed says nothing about them. Hold on to the ones here and
  // put back those whose task is in the backup.
  const taskIds = new Set(backup.tables.commitments.map((row) => row.id));
  const held = new Map<TableName, Row[]>();
  for (const table of ON_TASKS) if (kept.has(table)) held.set(table, (await readAll(table)).filter((row) => taskIds.has(row.commitment_id)));
  for (const table of [...TABLES].reverse()) {
    if (kept.has(table)) continue;
    onStep(`Clearing ${table.replace(/_/g, " ")}…`);
    const cleared = await supabase.from(table).delete().not(ANY_ROW[table], "is", null);
    if (cleared.error) throw new Error(cleared.error.message);
  }
  for (const table of TABLES) {
    if (kept.has(table) && !held.has(table)) continue;
    const rows = (held.get(table) ?? backup.tables[table]).map((row) => cleanRow(table, row));
    for (let i = 0; i < rows.length; i += CHUNK) {
      onStep(`Restoring ${table.replace(/_/g, " ")} (${Math.min(i + CHUNK, rows.length)} of ${rows.length})…`);
      const inserted = await supabase.from(table).insert(rows.slice(i, i + CHUNK));
      if (inserted.error) throw new Error(inserted.error.message);
    }
  }
  if (backup.settings) {
    onStep("Restoring settings…");
    const saved = await supabase.from("settings").upsert(cleanRow("areas", backup.settings));
    if (saved.error) throw new Error(saved.error.message);
  }
}

export function downloadJson(data: unknown, fileName: string): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function backupFileName(prefix = "journal-backup"): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${prefix}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}
