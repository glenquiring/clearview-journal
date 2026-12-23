// Path: src/lib/areas.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { focusedArea, hiddenFor } from "./areas";
import { Area } from "./types";

const area = (id: string): Area => ({ id, name: id, color: "primary", sort_order: 0, asks_purpose: true });
const areas = [area("work"), area("personal"), area("home")];

describe("showing one area", () => {
  it("comes back as the area that was picked, or all", () => {
    expect(focusedArea(areas, hiddenFor(areas, "personal"))).toBe("personal");
    expect(focusedArea(areas, hiddenFor(areas, null))).toBeNull();
  });
  it("reads the old kind of setting, with some hidden, as all", () => {
    expect(focusedArea(areas, ["home"])).toBeNull();
  });
  it("goes back to all when an area is added or the shown one is deleted", () => {
    const hidden = hiddenFor(areas, "work");
    expect(focusedArea([...areas, area("new")], hidden)).toBeNull();
    expect(focusedArea(areas.slice(1), hidden)).toBeNull();
  });
  it("does not treat a journal's only area as a choice", () => {
    expect(focusedArea([area("work")], [])).toBeNull();
  });
});
