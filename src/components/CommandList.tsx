// Path: src/components/CommandList.tsx   Change type: NEW
// The box you type into and the list of matching commands. Used by the
// command bar (Ctrl + K) and at the top of the help panel.

import { CornerDownLeft } from "lucide-react";
import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { Command } from "../lib/commands";

interface Props {
  text: string;
  onText: (text: string) => void;
  commands: Command[];
  onRun: (command: Command) => void;
  placeholder: string;
  autoFocus?: boolean;
  /** Shown under the box when something was typed and nothing matched. */
  emptyNote?: string;
}

export default function CommandList({ text, onText, commands, onRun, placeholder, autoFocus, emptyNote }: Props) {
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => setActive(0), [text]);
  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  const onKey = (e: KeyboardEvent) => {
    if (commands.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % commands.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + commands.length) % commands.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      onRun(commands[Math.min(active, commands.length - 1)]);
    }
  };

  return (
    <div className="cmd">
      <input
        ref={input}
        className="cmd-input"
        type="text"
        role="combobox"
        aria-label="Type a command or a question"
        aria-expanded={commands.length > 0}
        aria-controls="cmd-results"
        aria-activedescendant={commands.length > 0 ? `cmd-${commands[Math.min(active, commands.length - 1)].id}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={text}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={onKey}
      />
      {commands.length > 0 && (
        <ul id="cmd-results" className="cmd-results" role="listbox" aria-label="Matching commands">
          {commands.map((c, i) => (
            <li key={c.id} id={`cmd-${c.id}`} role="option" aria-selected={i === active}>
              <button type="button" className={i === active ? "cmd-row on" : "cmd-row"} tabIndex={-1} onMouseEnter={() => setActive(i)} onClick={() => onRun(c)}>
                <span className="row-text">
                  <span className="row-title">{c.label}</span>
                  <span className="row-meta">{c.hint}</span>
                </span>
                {i === active && <CornerDownLeft size={16} aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {commands.length === 0 && text.trim() !== "" && emptyNote && <p className="muted small note">{emptyNote}</p>}
    </div>
  );
}
