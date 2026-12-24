// Path: src/components/QuickTips.tsx   Change type: NEW
// Quick Tips on Today: one program tip, changing every two hours. It can be
// closed down to a single line, and the choice is remembered on this device.

import { ChevronDown, ChevronRight, Lightbulb } from "lucide-react";
import { useEffect, useState } from "react";
import { HelpKey } from "../lib/help";
import { msToNextTip, Tip, tipIndex, TIPS } from "../lib/tips";

const HIDE_KEY = "cj-tips-closed";
const readClosed = () => {
  try {
    return localStorage.getItem(HIDE_KEY) === "1";
  } catch {
    return false;
  }
};

interface Props {
  onLearn: (ask: { topic: HelpKey; word?: string }) => void;
  onVisit: (place: NonNullable<Tip["open"]>) => void;
}

export default function QuickTips({ onLearn, onVisit }: Props) {
  const [closed, setClosed] = useState(readClosed);
  const [now, setNow] = useState(() => new Date());
  const [ahead, setAhead] = useState(0);

  // Change on the hour while open, and catch up after the phone or laptop has slept.
  useEffect(() => {
    const catchUp = () => {
      const time = new Date();
      if (tipIndex(time) !== tipIndex(now)) setAhead(0);
      setNow(time);
    };
    const timer = window.setTimeout(catchUp, msToNextTip(now) + 500);
    const onShow = () => document.visibilityState === "visible" && catchUp();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [now]);

  const toggle = () => {
    setClosed(!closed);
    try {
      localStorage.setItem(HIDE_KEY, closed ? "0" : "1");
    } catch {
      // Not remembered on this device; the tips still open and close.
    }
  };

  const tip = TIPS[tipIndex(now, ahead)];
  const place = tip.open;
  return (
    <section className="tips" aria-labelledby="tips-h">
      <h2 id="tips-h">
        <button className="tips-head" aria-expanded={!closed} onClick={toggle}>
          <Lightbulb size={18} aria-hidden="true" /> Quick Tips
          {closed ? <ChevronRight size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
        </button>
      </h2>
      {!closed && (
        <div className="tips-body">
          <span className="eyebrow sub">Program Tip</span>
          <strong className="tips-title">{tip.title}</strong>
          <p>{tip.text}</p>
          <div className="tips-actions">
            {place && (
              <button className="link-row" onClick={() => onVisit(place)}>
                Take me there
              </button>
            )}
            <button className="link-row" onClick={() => onLearn(tip.word ? { topic: "glossary", word: tip.word } : { topic: tip.topic ?? "today" })}>
              Learn more
            </button>
            <button className="link-row" onClick={() => setAhead(ahead + 1)}>
              Next tip
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
