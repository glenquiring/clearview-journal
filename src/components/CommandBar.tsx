// Path: src/components/CommandBar.tsx   Change type: NEW
// Ctrl + K: a box in the middle of the screen for plain-language commands.

import { useEffect, useState } from "react";
import { Command } from "../lib/commands";
import CommandList from "./CommandList";

export default function CommandBar({ match, onRun, onClose }: { match: (text: string) => Command[]; onRun: (command: Command) => void; onClose: () => void }) {
  const [text, setText] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="cmd-overlay" onClick={onClose}>
      <div className="cmd-box" role="dialog" aria-modal="true" aria-label="Command bar" onClick={(e) => e.stopPropagation()}>
        <CommandList
          text={text}
          onText={setText}
          commands={match(text)}
          onRun={onRun}
          autoFocus
          placeholder="Where to, or what to do? Try “new task call Maria Friday”"
          emptyNote="Nothing matches. Try a screen name, “new task…”, “find…”, or “help”."
        />
        <p className="cmd-foot muted small">↑ ↓ to move · Enter to choose · Esc to close</p>
      </div>
    </div>
  );
}
