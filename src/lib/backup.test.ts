// Path: src/lib/backup.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { countRows, parseBackup } from "./backup";

const file = (tables: Record<string, unknown>) => JSON.stringify({ app: "clearview-journal", version: 1, exported_at: "2026-12-21T00:00:00Z", tables, settings: null });

describe("backup files", () => {
  it("notes the tables an older backup was made without, so restoring leaves them alone", () => {
    const old = parseBackup(file({ areas: [{ id: "a" }], commitments: [] }));
    expect(old.absent).toContain("health_days");
    expect(old.absent).toContain("health_measures");
    expect(old.absent).toContain("task_steps");
    expect(old.absent).not.toContain("areas");
    expect(old.absent).not.toContain("commitments");
    expect(old.tables.health_days).toEqual([]);
    expect(countRows(old)).toBe(1);
  });

  it("restores the health log from a backup that has it, even when it is empty", () => {
    const current = parseBackup(file({ health_days: [{ day: "2026-12-21", pain_back: "small" }], health_measures: [] }));
    expect(current.absent).not.toContain("health_days");
    expect(current.absent).not.toContain("health_measures");
    expect(current.tables.health_days).toHaveLength(1);
  });

  it("refuses a file that is not a journal backup", () => {
    expect(() => parseBackup("not json")).toThrow("isn't a journal backup");
    expect(() => parseBackup(JSON.stringify({ app: "other" }))).toThrow("isn't a journal backup");
  });
});
