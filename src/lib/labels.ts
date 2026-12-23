// Path: src/lib/labels.ts   Change type: NEW
// Categories, subcategories and tags are all labels on an entry.

import { Area, Tag } from "./types";

/**
 * The labels an entry in this area may keep: a subcategory that belongs to a
 * different area is dropped, so moving an entry to another area cannot leave
 * it carrying the old area's subcategories.
 */
export function labelsForArea(tags: Tag[], ids: string[], areaId: string | null): string[] {
  const byId = new Map(tags.map((t) => [t.id, t]));
  return ids.filter((id) => {
    const tag = byId.get(id);
    return !tag || tag.kind !== "subcategory" || !tag.area_id || tag.area_id === areaId;
  });
}

/** Whether an area's entries are asked for a purpose, a part of my job and an activity. No area asks. */
export function asksPurpose(areas: Area[], areaId: string | null): boolean {
  // "!== false": a copy kept on the device from before this setting existed has no value.
  return areas.find((a) => a.id === areaId)?.asks_purpose !== false;
}
