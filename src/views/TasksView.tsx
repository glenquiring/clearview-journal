// Path: src/views/TasksView.tsx   Change type: NEW
// Open tasks by priority flag, with recently finished tasks below.

import { Plus } from "lucide-react";
import { useState } from "react";
import { SheetTarget } from "../components/EntrySheet";
import TaskRow from "../components/TaskRow";
import { localDateStr } from "../lib/dates";
import { daysOverdue, tasksByTier, withoutFutureRepeats } from "../lib/ledger";
import { useLedger } from "../lib/store";
import { areaVar } from "../lib/themes";
import { FLAG_LABELS } from "../lib/types";

const TIER_TITLES: Record<string, string> = {
  ...FLAG_LABELS,
  executive_directive: "Executive directive",
  strategic_investment: "Strategic investment",
};
const RECENT = 20;

export default function TasksView({ onOpen }: { onOpen: (target: SheetTarget) => void }) {
  const { visible, tags, links } = useLedger();
  const today = localDateStr();
  const [tagId, setTagId] = useState("");
  const [showDone, setShowDone] = useState(false);

  const tagged = tagId ? new Set(links.filter((l) => l.tag_id === tagId).map((l) => l.commitment_id)) : null;
  const tasks = visible.filter((c) => c.kind === "task" && (!tagged || tagged.has(c.id)));
  const open = withoutFutureRepeats(tasks, today).filter((t) => !t.done);
  const overdue = open.filter((t) => daysOverdue(t, today) > 0).length;
  const done = tasks
    .filter((t) => t.done)
    .sort((a, b) => (b.done_at ?? "").localeCompare(a.done_at ?? ""))
    .slice(0, RECENT);
  const openEdit = (id: string) => onOpen({ mode: "edit", id });

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">
            {open.length} open{overdue > 0 ? ` · ${overdue} overdue` : ""}
          </div>
          <h1>Tasks</h1>
        </div>
        <button className="btn primary" onClick={() => onOpen({ mode: "new", kind: "task" })}>
          <Plus size={18} aria-hidden="true" /> Task
        </button>
      </header>

      {tags.length > 0 && (
        <div className="chips" role="group" aria-label="Filter by tag">
          <button className={tagId === "" ? "chip on" : "chip plain"} aria-pressed={tagId === ""} onClick={() => setTagId("")}>
            All tags
          </button>
          {tags.map((t) => (
            <button key={t.id} className={tagId === t.id ? "chip on" : "chip plain"} aria-pressed={tagId === t.id} onClick={() => setTagId(t.id)}>
              <span className="dot" style={{ background: areaVar(t.color) }} aria-hidden="true" />
              {t.name}
            </button>
          ))}
        </div>
      )}

      {open.length === 0 && <p className="empty">No open tasks{tagId ? " with this tag" : ""}.</p>}
      {tasksByTier(open).map((group) => (
        <section key={group.flag} aria-label={TIER_TITLES[group.flag]}>
          <h2>
            {TIER_TITLES[group.flag]} <span className="count">{group.tasks.length}</span>
          </h2>
          <ul className="list">
            {group.tasks.map((t) => (
              <TaskRow key={t.id} task={t} today={today} onOpen={openEdit} />
            ))}
          </ul>
        </section>
      ))}

      {done.length > 0 && (
        <section aria-label="Recently done">
          <button className="btn small" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? "Hide" : "Show"} recently done ({done.length})
          </button>
          {showDone && (
            <ul className="list spaced">
              {done.map((t) => (
                <TaskRow key={t.id} task={t} today={today} onOpen={openEdit} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
