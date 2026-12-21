// Path: src/lib/labels.ts   Change type: NEW
// Categories, subcategories and tags are all labels on an entry.

import { Tag } from "./types";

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
