// Path: src/components/HelpPanel.tsx   Change type: NEW
// Help that slides in from the right, opened on the topic for the screen in
// view. The command box at the top is the same one Ctrl + K opens.

import { ChevronLeft, ChevronRight, Lightbulb, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Command } from "../lib/commands";
import { GLOSSARY } from "../lib/glossary";
import { HELP, HelpKey, HOW_TO } from "../lib/help";
import CommandList from "./CommandList";

const TOPIC_ORDER: HelpKey[] = ["glossary", "today", "journal", "week", "tasks", "expenses", "reports", "search", "capture", "year", "import", "reference", "settings", "entry", "expense", "commands"];

interface Props {
  /** The topic for the screen in view. */
  context: HelpKey;
  /** A topic asked for by name, for example from the command bar. */
  asked: { topic: HelpKey; note?: string } | null;
  match: (text: string) => Command[];
  onRun: (command: Command) => void;
  onClose: () => void;
}

export default function HelpPanel({ context, asked, match, onRun, onClose }: Props) {
  const [topicKey, setTopicKey] = useState<HelpKey | "index">(asked?.topic ?? context);
  const [note, setNote] = useState<string | undefined>(asked?.note);
  const [text, setText] = useState("");

  useEffect(() => {
    if (asked) {
      setTopicKey(asked.topic);
      setNote(asked.note);
      setText("");
    }
  }, [asked]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const open = (key: HelpKey | "index") => {
    setTopicKey(key);
    setNote(undefined);
  };
  const topic = topicKey === "index" ? null : HELP[topicKey];

  return (
    <div className="help-overlay" onClick={onClose}>
      <aside className="help-panel" role="dialog" aria-modal="true" aria-label="Help" onClick={(e) => e.stopPropagation()}>
        <header className="help-head">
          <h2>Help</h2>
          <button className="icon-btn" aria-label="Close help" onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </button>
        </header>

        <div className="help-body">
          <CommandList
            text={text}
            onText={setText}
            commands={text.trim() === "" ? [] : match(text)}
            onRun={onRun}
            placeholder="Type a command or a question…"
            emptyNote="Nothing matches yet. Try a screen name, “new task…”, or a word from what you need."
          />

          {text.trim() === "" && topic && (
            <>
              <button className="link-row" onClick={() => open("index")}>
                <ChevronLeft size={16} aria-hidden="true" /> All help topics
              </button>
              <h3 className="help-title">{topic.title}</h3>
              <p className="help-intro">{topic.intro}</p>
              {note && (
                <p className="help-answer" role="status">
                  {note}
                </p>
              )}
              {topicKey === "glossary" &&
                GLOSSARY.map((group) => (
                  <section key={group.heading} className="help-section">
                    <h4>{group.heading}</h4>
                    <dl className="glossary">
                      {group.terms.map((t) => (
                        <div key={t.word}>
                          <dt>
                            {t.word} {t.was && <span className="muted-inline small">was “{t.was}”</span>}
                          </dt>
                          <dd>
                            {t.means} <em>{t.asks}</em>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ))}
              {topicKey !== "glossary" && topic.sections.map((section) => (
                <section key={section.heading} className="help-section">
                  <h4>{section.heading}</h4>
                  <ul>
                    {section.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </section>
              ))}
              {topic.tip && (
                <p className="help-tip">
                  <Lightbulb size={16} aria-hidden="true" />
                  <span>
                    <strong>Tip.</strong> {topic.tip}
                  </span>
                </p>
              )}
            </>
          )}

          {text.trim() === "" && !topic && (
            <>
              <h3 className="help-title">All help topics</h3>
              <ul className="help-index">
                {TOPIC_ORDER.map((key) => (
                  <li key={key}>
                    <button className="more-row" onClick={() => open(key)}>
                      <span className="row-text">
                        <span className="row-title">{HELP[key].title}</span>
                        <span className="row-meta">{HELP[key].intro}</span>
                      </span>
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              <h3 className="help-title">How do I…</h3>
              {HOW_TO.map((h) => (
                <details key={h.question} className="help-howto">
                  <summary>{h.question}</summary>
                  <p>{h.answer}</p>
                  <button className="link-row" onClick={() => open(h.topic)}>
                    More in “{HELP[h.topic].title}” <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </details>
              ))}
            </>
          )}
        </div>
        <footer className="help-foot muted small">Press Ctrl + K anywhere to type a command.</footer>
      </aside>
    </div>
  );
}
