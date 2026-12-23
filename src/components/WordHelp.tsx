// Path: src/components/WordHelp.tsx   Change type: NEW
// A small question mark beside a word. Pressing it shows the word's definition
// from the glossary in place, without leaving the screen.

import { CircleHelp } from "lucide-react";
import { useId, useState } from "react";
import { term } from "../lib/glossary";

export default function WordHelp({ words }: { words: string[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const found = words.map(term).filter((t) => t !== undefined);
  if (found.length === 0) return null;
  return (
    <>
      <button type="button" className="word-help" aria-label={`What does ${words.map((w) => `“${w}”`).join(" or ")} mean?`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <CircleHelp size={16} aria-hidden="true" />
      </button>
      {open && (
        <span id={id} className="word-means" role="note">
          {found.map((t) => (
            <span key={t.word}>
              <strong>{t.word}.</strong> {t.means} <em>{t.asks}</em>
            </span>
          ))}
        </span>
      )}
    </>
  );
}
