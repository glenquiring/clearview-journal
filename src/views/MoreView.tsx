// Path: src/views/MoreView.tsx   Change type: NEW
// The screens that don't fit in the bottom bar.

import { BookOpen, ChevronRight, FileInput, Flag, Mic, Search, Settings as SettingsIcon, HeartPulse } from "lucide-react";

export type MoreTarget = "year" | "reports" | "search" | "capture" | "import" | "health" | "reference" | "settings";

const ITEMS: { target: MoreTarget; label: string; hint: string; Icon: typeof Flag }[] = [
  { target: "search", label: "Search", hint: "Find any entry by word, kind, area or activity", Icon: Search },
  { target: "year", label: "Year plan", hint: "Milestones and hard deadlines, month by month", Icon: Flag },
  { target: "capture", label: "Speak it in", hint: "Say or type it; Claude sorts it into entries", Icon: Mic },
  { target: "import", label: "Outlook", hint: "Send entries to Outlook, or bring a calendar in", Icon: FileInput },
  { target: "health", label: "Health", hint: "Daily check-in, pain levels, weight, and trends for your doctor", Icon: HeartPulse },
  { target: "reference", label: "Documents", hint: "Files kept at hand, such as the case document", Icon: BookOpen },
  { target: "settings", label: "Settings", hint: "Themes, areas, purposes, expenses, backup", Icon: SettingsIcon },
];

export default function MoreView({ onGo }: { onGo: (target: MoreTarget) => void }) {
  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">ClearView Journal</div>
          <h1>More</h1>
        </div>
      </header>
      <ul className="list">
        {ITEMS.map(({ target, label, hint, Icon }) => (
          <li key={target} className="row">
            <button className="row-main more-row" onClick={() => onGo(target)}>
              <Icon size={22} aria-hidden="true" />
              <span className="row-text">
                <span className="row-title">{label}</span>
                <span className="row-meta">{hint}</span>
              </span>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
