// Path: src/components/TagPicker.tsx   Change type: REPLACEMENT (a compact dropdown in place of chips)
// A dropdown with a tick list: one line when closed, showing what is chosen.
// Open, it lists every category (or tag) with a find box, and creates a new
// one in place. Categories and tags share this component.

import { Check, ChevronDown, Plus } from "lucide-react";
import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { tagUsage } from "../lib/ledger";
import { term } from "../lib/glossary";
import { useLedger } from "../lib/store";
import { areaVar } from "../lib/themes";
import { KIND_WORDS, TagKind } from "../lib/types";

const COLORS: Record<TagKind, "primary" | "violet" | "sky"> = { category: "primary", subcategory: "violet", tag: "sky" };

interface Props {
  /** The entry's categories, subcategories and tags together; each picker shows and changes only its own kind. */
  value: string[];
  onChange: (tagIds: string[]) => void;
  kind?: TagKind;
  /** The entry's area. Subcategories are offered only for their own area. */
  areaId?: string | null;
}

export default function TagPicker({ value, onChange, kind = "tag", areaId = null }: Props) {
  const words = { title: KIND_WORDS[kind].field, asks: term(KIND_WORDS[kind].field)?.asks, none: "None chosen", find: `Find or create ${KIND_WORDS[kind].a}…` };
  const ledger = useLedger();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const find = useRef<HTMLInputElement>(null);
  const usage = useMemo(() => tagUsage(ledger.links), [ledger.links]);

  // Categories keep their alphabetical order, so coded names (L1, L2, C, SP) stay grouped; tags list the most used first.
  const mine = ledger.tags
    .filter((t) => t.kind === kind && (kind !== "subcategory" || !t.area_id || t.area_id === areaId))
    .sort((a, b) => (kind === "tag" ? (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0) : 0) || a.name.localeCompare(b.name));
  const selected = mine.filter((t) => value.includes(t.id));
  const query = text.trim().toLowerCase();
  const shown = mine.filter((t) => t.name.toLowerCase().includes(query));
  const exact = ledger.tags.some((t) => t.name.toLowerCase() === query);

  useEffect(() => {
    if (!open) return;
    find.current?.focus();
    const outside = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  const create = async () => {
    const tag = await ledger.addTag(text, COLORS[kind], kind, areaId);
    if (tag) {
      if (!value.includes(tag.id)) onChange([...value, tag.id]);
      setText("");
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && open) {
      e.stopPropagation(); // close the list, not the whole panel
      e.nativeEvent.stopImmediatePropagation();
      setOpen(false);
    } else if (e.key === "Enter" && e.target === find.current) {
      e.preventDefault(); // never save the whole entry from the find box
      if (shown.length === 1) {
        toggle(shown[0].id);
        setText("");
      } else if (query && !exact) void create();
    }
  };

  return (
    <div className="field grow dd" ref={root} onKeyDown={onKeyDown}>
      <span id={`${kind}-label`}>{words.title}</span>
      {words.asks && <small className="ask">{words.asks}</small>}
      <button type="button" className="dd-btn" aria-haspopup="listbox" aria-expanded={open} aria-labelledby={`${kind}-label ${kind}-summary`} onClick={() => setOpen((o) => !o)}>
        <span id={`${kind}-summary`} className={selected.length === 0 ? "dd-summary none" : "dd-summary"}>
          {selected.length === 0 ? words.none : selected.map((t) => t.name).join(", ")}
        </span>
        {selected.length > 1 && <span className="dd-count">{selected.length}</span>}
        <ChevronDown size={18} aria-hidden="true" className={open ? "dd-chevron up" : "dd-chevron"} />
      </button>

      {open && (
        <div className="dd-panel">
          <input ref={find} type="text" aria-label={words.find} placeholder={words.find} value={text} maxLength={40} onChange={(e) => setText(e.target.value)} />
          <ul className="dd-list" role="listbox" aria-multiselectable="true" aria-label={words.title}>
            {shown.map((t) => {
              const on = value.includes(t.id);
              return (
                <li key={t.id} role="option" aria-selected={on}>
                  <button type="button" className={on ? "dd-row on" : "dd-row"} onClick={() => toggle(t.id)}>
                    <span className="dd-box" aria-hidden="true">
                      {on && <Check size={14} />}
                    </span>
                    <span className="dot" style={{ background: areaVar(t.color) }} aria-hidden="true" />
                    <span className="dd-name">{t.name}</span>
                  </button>
                </li>
              );
            })}
            {shown.length === 0 && !query && <li className="dd-note muted small">None yet. Type a name to create one.</li>}
            {query && !exact && (
              <li>
                <button type="button" className="dd-row create" onClick={() => void create()}>
                  <Plus size={16} aria-hidden="true" /> Create “{text.trim()}”
                </button>
              </li>
            )}
          </ul>
          <button type="button" className="btn small dd-done" onClick={() => setOpen(false)}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}
