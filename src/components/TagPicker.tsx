// Path: src/components/TagPicker.tsx   Change type: NEW
// Selected tags as chips, a type-ahead box, the most-used tags offered first,
// and a new tag created in place.

import { X } from "lucide-react";
import { KeyboardEvent, useMemo, useState } from "react";
import { tagUsage } from "../lib/ledger";
import { useLedger } from "../lib/store";
import { areaVar } from "../lib/themes";

const SUGGESTIONS = 5;

export default function TagPicker({ value, onChange }: { value: string[]; onChange: (tagIds: string[]) => void }) {
  const ledger = useLedger();
  const [text, setText] = useState("");
  const usage = useMemo(() => tagUsage(ledger.links), [ledger.links]);
  const selected = ledger.tags.filter((t) => value.includes(t.id));
  const query = text.trim().toLowerCase();
  const suggestions = ledger.tags
    .filter((t) => !value.includes(t.id) && t.name.toLowerCase().includes(query))
    .sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0) || a.name.localeCompare(b.name))
    .slice(0, SUGGESTIONS);
  const exact = ledger.tags.some((t) => t.name.toLowerCase() === query);

  const create = async () => {
    const tag = await ledger.addTag(text);
    if (tag) {
      if (!value.includes(tag.id)) onChange([...value, tag.id]);
      setText("");
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault(); // never submit the whole sheet from the tag box
    if (query) void create();
  };

  return (
    <div className="field">
      <label htmlFor="tag-input">
        <span>Tags</span>
      </label>
      {selected.length > 0 && (
        <div className="chips">
          {selected.map((t) => (
            <button key={t.id} type="button" className="chip on" aria-label={`Remove tag ${t.name}`} onClick={() => onChange(value.filter((id) => id !== t.id))}>
              <span className="dot" style={{ background: areaVar(t.color) }} aria-hidden="true" />
              {t.name}
              <X size={14} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      <input id="tag-input" type="text" placeholder="Find or create a tag…" value={text} maxLength={40} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} />
      {(suggestions.length > 0 || (query && !exact)) && (
        <div className="chips">
          {suggestions.map((t) => (
            <button key={t.id} type="button" className="chip plain" onClick={() => { onChange([...value, t.id]); setText(""); }}>
              <span className="dot" style={{ background: areaVar(t.color) }} aria-hidden="true" />
              {t.name}
            </button>
          ))}
          {query && !exact && (
            <button type="button" className="chip create" onClick={() => void create()}>
              Create “{text.trim()}”
            </button>
          )}
        </div>
      )}
    </div>
  );
}
