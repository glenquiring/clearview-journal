// Path: src/lib/areas.ts   Change type: NEW
// Which area the screens are showing: one, or all of them. Stored as the list of
// hidden areas the settings have always held, so the database does not change.

import { Area } from "./types";

/**
 * The one area being shown, or null for all. Anything other than exactly one area
 * left showing (a new area added since, the shown one deleted) reads as all, so
 * entries never go missing without a button saying why.
 */
export function focusedArea(areas: Area[], hiddenIds: string[]): string | null {
  const hidden = areas.filter((a) => hiddenIds.includes(a.id));
  const shown = areas.filter((a) => !hiddenIds.includes(a.id));
  return hidden.length > 0 && shown.length === 1 ? shown[0].id : null;
}

/** What to store to show one area, or all of them when null. */
export function hiddenFor(areas: Area[], focus: string | null): string[] {
  return focus === null ? [] : areas.filter((a) => a.id !== focus).map((a) => a.id);
}
