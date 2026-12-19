// Path: src/views/SettingsView.tsx   Change type: REPLACEMENT (Phase 2: tags, back button)
import { ChevronLeft, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { useLedger } from "../lib/store";
import { supabase } from "../lib/supabase";
import { AREA_COLORS, areaVar, THEME_NAMES, THEMES } from "../lib/themes";
import { tagUsage } from "../lib/ledger";
import { Area, AreaColor, Tag } from "../lib/types";

const COLOR_LABELS: Record<AreaColor, string> = {
  primary: "Main",
  accent: "Accent",
  violet: "Violet",
  amber: "Amber",
  rose: "Rose",
  sky: "Sky",
};

export default function SettingsView({ email, onBack }: { email: string; onBack: () => void }) {
  const ledger = useLedger();
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<AreaColor>("rose");

  const addArea = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (await ledger.addArea(newName, newColor)) setNewName("");
  };

  return (
    <div className="settings">
      <header className="day-head">
        <div>
          <div className="eyebrow">Settings</div>
          <h1>Appearance and lists</h1>
        </div>
        <button className="btn small" onClick={onBack}>
          <ChevronLeft size={18} aria-hidden="true" /> Back
        </button>
      </header>

      <section aria-labelledby="themes-h">
        <h2 id="themes-h">Color theme</h2>
        <p className="muted">The theme follows you to every device you sign in on.</p>
        <div className="theme-grid">
          {THEME_NAMES.map((name) => {
            const p = THEMES[name];
            const on = ledger.settings.theme === name;
            return (
              <button key={name} className={on ? "theme on" : "theme"} aria-pressed={on} onClick={() => void ledger.setTheme(name)}>
                <span className="swatches" aria-hidden="true">
                  <span style={{ background: p.primary }} />
                  <span style={{ background: p.accent }} />
                  <span style={{ background: p.bg }} />
                </span>
                <span className="row-text">
                  <span className="row-title">{p.label}</span>
                  <span className="row-meta">{p.description}</span>
                </span>
                {on && <span className="pill accent">In use</span>}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="areas-h">
        <h2 id="areas-h">Areas</h2>
        <p className="muted">Every entry belongs to an area. Deleting an area keeps its entries, with no area.</p>
        <ul className="list">
          {ledger.areas.map((a) => (
            <AreaRow key={a.id} area={a} />
          ))}
        </ul>
        <form className="area-add" onSubmit={addArea}>
          <label className="field grow">
            <span>New area</span>
            <input type="text" value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} />
          </label>
          <label className="field">
            <span>Color</span>
            <select value={newColor} onChange={(e) => setNewColor(e.target.value as AreaColor)}>
              {AREA_COLORS.map((c) => (
                <option key={c} value={c}>
                  {COLOR_LABELS[c]}
                </option>
              ))}
            </select>
          </label>
          <button className="btn primary" type="submit" disabled={!newName.trim()}>
            Add
          </button>
        </form>
      </section>

      <section aria-labelledby="tags-h">
        <h2 id="tags-h">Tags</h2>
        <p className="muted">Create tags while adding an entry. Deleting a tag removes it from its entries; the entries stay.</p>
        {ledger.tags.length === 0 ? (
          <p className="empty">No tags yet.</p>
        ) : (
          <ul className="list">
            {ledger.tags.map((t) => (
              <TagRow key={t.id} tag={t} uses={tagUsage(ledger.links).get(t.id) ?? 0} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="account-h">
        <h2 id="account-h">Account</h2>
        <div className="card pad account">
          <span className="muted">Signed in as {email}</span>
          <button className="btn" onClick={() => void supabase.auth.signOut()}>
            Sign out
          </button>
        </div>
        <p className="muted small">ClearView Journal · Phase 2</p>
      </section>
    </div>
  );
}

function AreaRow({ area }: { area: Area }) {
  const ledger = useLedger();
  const [name, setName] = useState(area.name);
  const [confirm, setConfirm] = useState(false);

  const rename = () => {
    const next = name.trim();
    if (!next) return setName(area.name);
    if (next !== area.name) void ledger.updateArea(area.id, { name: next });
  };

  return (
    <li className="row area-row">
      <span className="dot big" style={{ background: areaVar(area.color) }} aria-hidden="true" />
      <input
        className="grow"
        type="text"
        aria-label={`Name of area ${area.name}`}
        value={name}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
        onBlur={rename}
      />
      <select
        aria-label={`Color of area ${area.name}`}
        value={area.color}
        onChange={(e) => void ledger.updateArea(area.id, { color: e.target.value as AreaColor })}
      >
        {AREA_COLORS.map((c) => (
          <option key={c} value={c}>
            {COLOR_LABELS[c]}
          </option>
        ))}
      </select>
      {confirm ? (
        <button className="btn danger small" onClick={() => void ledger.deleteArea(area.id)}>
          Confirm
        </button>
      ) : (
        <button className="icon-btn" aria-label={`Delete area ${area.name}`} onClick={() => setConfirm(true)}>
          <Trash2 size={18} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

function TagRow({ tag, uses }: { tag: Tag; uses: number }) {
  const ledger = useLedger();
  const [name, setName] = useState(tag.name);
  const [confirm, setConfirm] = useState(false);

  const rename = () => {
    const next = name.trim();
    if (!next) return setName(tag.name);
    if (next !== tag.name) void ledger.updateTag(tag.id, { name: next }).then((ok) => !ok && setName(tag.name));
  };

  return (
    <li className="row area-row">
      <span className="dot big" style={{ background: areaVar(tag.color) }} aria-hidden="true" />
      <input className="grow" type="text" aria-label={`Name of tag ${tag.name}`} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={rename} />
      <span className="row-meta count">{uses}</span>
      <select aria-label={`Color of tag ${tag.name}`} value={tag.color} onChange={(e) => void ledger.updateTag(tag.id, { color: e.target.value as AreaColor })}>
        {AREA_COLORS.map((c) => (
          <option key={c} value={c}>
            {COLOR_LABELS[c]}
          </option>
        ))}
      </select>
      {confirm ? (
        <button className="btn danger small" onClick={() => void ledger.deleteTag(tag.id)}>
          Confirm
        </button>
      ) : (
        <button className="icon-btn" aria-label={`Delete tag ${tag.name}`} onClick={() => setConfirm(true)}>
          <Trash2 size={18} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
