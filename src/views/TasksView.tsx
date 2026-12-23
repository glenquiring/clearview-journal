// Path: src/views/TasksView.tsx   Change type: NEW
// Open tasks by priority flag, with recently finished tasks below.

import { Plus } from "lucide-react";
import { useState } from "react";
import AreaFilter from "../components/AreaFilter";
import { SheetTarget } from "../components/EntrySheet";
import TaskRow from "../components/TaskRow";
import { localDateStr } from "../lib/dates";
import { daysOverdue, tasksByTier, withoutFutureRepeats } from "../lib/ledger";
import { useLedger } from "../lib/store";
import { ANY_LABEL, Commitment, FLAG_ASKS, FLAG_LABELS, KIND_WORDS, LABEL_KINDS, sourceLabel } from "../lib/types";

const TIER_TITLES: Record<string, string> = {
  ...FLAG_LABELS,
};
const TIER_ASKS: Record<string, string> = { ...FLAG_ASKS };
const RECENT = 20;

export default function TasksView({ onOpen }: { onOpen: (target: SheetTarget) => void }) {
  const { visible, tags, links } = useLedger();
  const today = localDateStr();
  const [tagId, setTagId] = useState("");
  const [showDone, setShowDone] = useState(false);

  const tagged = tagId ? new Set(links.filter((l) => l.tag_id === tagId).map((l) => l.commitment_id)) : null;
  const [source, setSource] = useState("");
  const sources = [...new Set(visible.filter((c) => c.kind === "task" && c.source).map((c) => c.source as string))].sort();
  const fromSource = (c: Commitment) => source === "" || (source === "me" ? !c.source : c.source === source);
  const tasks = visible.filter((c) => c.kind === "task" && (!tagged || tagged.has(c.id)) && fromSource(c));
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

      <AreaFilter />

      {(tags.length > 0 || sources.length > 0) && (
        <div className="field-row">
          {tags.length > 0 && (
            <label className="field grow">
              <span>{ANY_LABEL}</span>
              <select value={tagId} onChange={(e) => setTagId(e.target.value)}>
                <option value="">All</option>
                {LABEL_KINDS.map((kind) => {
                  const group = tags.filter((t) => t.kind === kind);
                  return group.length === 0 ? null : (
                    <optgroup key={kind} label={KIND_WORDS[kind].title}>
                      {group.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>
            </label>
          )}
          {sources.length > 0 && (
            <label className="field grow">
              <span>Added by</span>
              <select value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">Anyone</option>
                <option value="me">Me, in the app</option>
                {sources.map((name) => (
                  <option key={name} value={name}>
                    {sourceLabel(name)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {open.length === 0 && <p className="empty">No open tasks{tagId ? " with this choice" : ""}.</p>}
      {tasksByTier(open).map((group) => (
        <section key={group.flag} aria-label={TIER_TITLES[group.flag]}>
          <h2>
            {TIER_TITLES[group.flag]} <span className="count">{group.tasks.length}</span>
          </h2>
          {TIER_ASKS[group.flag] && <p className="ask">{TIER_ASKS[group.flag]}</p>}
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
