// Path: src/views/SearchView.tsx   Change type: NEW
// Find any entry by word, kind, area, tag and status.

import { useMemo, useState } from "react";
import { SheetTarget } from "../components/EntrySheet";
import { fmtShortDate } from "../lib/dates";
import { useDisplay } from "../lib/display";
import { commitmentDate, searchCommitments, SearchFilters } from "../lib/ledger";
import { useLedger } from "../lib/store";
import { CommitmentKind, KIND_LABELS } from "../lib/types";

const KINDS: CommitmentKind[] = ["task", "appointment", "milestone", "log"];
const LIMIT = 100;

export default function SearchView({ onOpen, initialText = "" }: { onOpen: (target: SheetTarget) => void; initialText?: string }) {
  const { commitments, blocks, links, tags, areas } = useLedger();
  const { meta, areaColor } = useDisplay();
  const [filters, setFilters] = useState<SearchFilters>({ text: initialText, kind: "", areaId: "", tagId: "", status: "all" });
  const set = (patch: Partial<SearchFilters>) => setFilters((f) => ({ ...f, ...patch }));

  const results = useMemo(
    () => searchCommitments(commitments, blocks, links, new Map(tags.map((t) => [t.id, t.name])), filters),
    [commitments, blocks, links, tags, filters],
  );
  const active = filters.text.trim() !== "" || filters.kind !== "" || filters.areaId !== "" || filters.tagId !== "" || filters.status !== "all";

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">{active ? `${results.length} found` : "Open entries and the past 13 months"}</div>
          <h1>Search</h1>
        </div>
      </header>

      <label className="field">
        <span>Words</span>
        <input type="search" placeholder="Title, person, place, notes or activity" value={filters.text} onChange={(e) => set({ text: e.target.value })} />
      </label>
      <div className="field-row">
        <label className="field half">
          <span>Kind</span>
          <select value={filters.kind} onChange={(e) => set({ kind: e.target.value as SearchFilters["kind"] })}>
            <option value="">Any kind</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="field half">
          <span>Status</span>
          <select value={filters.status} onChange={(e) => set({ status: e.target.value as SearchFilters["status"] })}>
            <option value="all">Open and done</option>
            <option value="open">Open</option>
            <option value="done">Done</option>
          </select>
        </label>
        <label className="field half">
          <span>Area</span>
          <select value={filters.areaId} onChange={(e) => set({ areaId: e.target.value })}>
            <option value="">Any area</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field half">
          <span>Purpose or activity</span>
          <select value={filters.tagId} onChange={(e) => set({ tagId: e.target.value })}>
            <option value="">Any</option>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!active ? (
        <p className="empty">Type a word or pick a filter.</p>
      ) : results.length === 0 ? (
        <p className="empty">Nothing matches.</p>
      ) : (
        <ul className="list">
          {results.slice(0, LIMIT).map((c) => (
            <li key={c.id} className="row">
              <button className="row-main" onClick={() => onOpen({ mode: "edit", id: c.id })}>
                <span className="row-time">
                  {fmtShortDate(commitmentDate(c, blocks))}
                  <span>{KIND_LABELS[c.kind]}</span>
                </span>
                <span className="bar" style={{ background: areaColor(c) }} aria-hidden="true" />
                <span className="row-text">
                  <span className={c.done ? "row-title struck" : "row-title"}>{c.title}</span>
                  <span className="row-meta">{meta(c)}</span>
                </span>
              </button>
              {c.done && <span className="pill done">Done</span>}
            </li>
          ))}
        </ul>
      )}
      {results.length > LIMIT && <p className="muted small">Showing the first {LIMIT}. Add a word or filter to narrow it.</p>}
    </div>
  );
}
