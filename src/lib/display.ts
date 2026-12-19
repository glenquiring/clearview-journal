// Path: src/lib/display.ts   Change type: NEW
// Shared wording for rows: area, person, place and tags for a commitment.

import { useMemo } from "react";
import { useLedger } from "./store";
import { areaVar } from "./themes";
import { Commitment, Tag } from "./types";

export function useDisplay() {
  const { areas, tags, links } = useLedger();
  return useMemo(() => {
    const areaById = new Map(areas.map((a) => [a.id, a]));
    const tagById = new Map(tags.map((t) => [t.id, t]));
    const tagsByCommitment = new Map<string, Tag[]>();
    for (const link of links) {
      const tag = tagById.get(link.tag_id);
      if (!tag) continue;
      const list = tagsByCommitment.get(link.commitment_id) ?? [];
      list.push(tag);
      tagsByCommitment.set(link.commitment_id, list);
    }
    const areaName = (c: Commitment) => (c.area_id && areaById.get(c.area_id)?.name) || "";
    const tagsOf = (c: Commitment) => tagsByCommitment.get(c.id) ?? [];
    return {
      areaName,
      tagsOf,
      areaColor: (c: Commitment) => {
        const area = c.area_id ? areaById.get(c.area_id) : undefined;
        return area ? areaVar(area.color) : "var(--line)";
      },
      /** "Work · Person · Place · extra · #tag" */
      meta: (c: Commitment, extra: string[] = []) =>
        [areaName(c), c.person, c.location, ...extra, ...tagsOf(c).map((t) => (t.kind === "category" ? t.name : `#${t.name}`))].filter(Boolean).join(" · "),
    };
  }, [areas, tags, links]);
}
