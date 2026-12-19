// Path: src/views/MoreView.tsx   Change type: NEW
// The screens that don't fit in the bottom bar.

import { BarChart3, ChevronRight, FileInput, Flag, Mic, Search, Settings as SettingsIcon } from "lucide-react";

export type MoreTarget = "year" | "reports" | "search" | "capture" | "import" | "settings";

const ITEMS: { target: MoreTarget; label: string; hint: string; Icon: typeof Flag }[] = [
  { target: "year", label: "Year plan", hint: "Milestones and hard deadlines, month by month", Icon: Flag },
  { target: "reports", label: "Reports", hint: "Time, tasks and expenses for any dates; print", Icon: BarChart3 },
  { target: "search", label: "Search", hint: "Find any entry by word, kind, area or tag", Icon: Search },
  { target: "capture", label: "Speak it in", hint: "Say or type it; Claude sorts it into entries", Icon: Mic },
  { target: "import", label: "Import from Outlook", hint: "Bring in a calendar file", Icon: FileInput },
  { target: "settings", label: "Settings", hint: "Themes, areas, tags, expenses, backup", Icon: SettingsIcon },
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
