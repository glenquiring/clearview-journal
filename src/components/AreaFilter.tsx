// Path: src/components/AreaFilter.tsx   Change type: NEW
// One tap shows one area. The choice holds in On Deck, Week, Tasks and the Year plan.

import { useLedger } from "../lib/store";
import { areaVar } from "../lib/themes";

export default function AreaFilter() {
  const { areas, focusAreaId, showArea } = useLedger();
  if (areas.length < 2) return null;
  return (
    <div className="chips" role="group" aria-label="Show">
      <button className={focusAreaId === null ? "chip pick on" : "chip pick"} aria-pressed={focusAreaId === null} onClick={() => void showArea(null)}>
        All
      </button>
      {areas.map((a) => (
        <button key={a.id} className={focusAreaId === a.id ? "chip pick on" : "chip pick"} aria-pressed={focusAreaId === a.id} onClick={() => void showArea(a.id)}>
          <span className="dot" style={{ background: areaVar(a.color) }} aria-hidden="true" />
          {a.name}
        </button>
      ))}
    </div>
  );
}
