// Path: src/views/SettingsView.tsx   Change type: REPLACEMENT (Phase 5: backup and restore)
import { ChevronLeft, Trash2 } from "lucide-react";
import ConnectedApps from "../components/ConnectedApps";
import { FormEvent, useState } from "react";
import { useLedger } from "../lib/store";
import { supabase } from "../lib/supabase";
import { AREA_COLORS, areaVar, THEME_NAMES, THEMES } from "../lib/themes";
import { backupFileName, countRows, downloadJson, exportBackup, parseBackup, restoreBackup } from "../lib/backup";
import { fmtRate, parsePositive } from "../lib/expenses";
import { tagUsage } from "../lib/ledger";
import { Area, AreaColor, ExpenseCategory, KIND_WORDS, Tag, TagKind } from "../lib/types";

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

  const [rate, setRate] = useState(ledger.settings.mileage_rate === null ? "" : String(ledger.settings.mileage_rate));
  const [rateNote, setRateNote] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState("");

  const saveRate = async () => {
    if (rate.trim() === "") {
      if (ledger.settings.mileage_rate !== null && (await ledger.setMileageRate(null))) setRateNote("Rate cleared.");
      return;
    }
    const value = parsePositive(rate, 4);
    if (value === null) return setRateNote("Enter dollars per mile, like 0.70.");
    if (value === ledger.settings.mileage_rate) return;
    if (await ledger.setMileageRate(value)) setRateNote(`Saved. New mileage lines start at $${fmtRate(value)} a mile; saved lines keep their own rate.`);
  };

  const [dataNote, setDataNote] = useState<string | null>(null);
  const [dataBusy, setDataBusy] = useState(false);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);

  const backUp = async () => {
    setDataBusy(true);
    try {
      const backup = await exportBackup();
      downloadJson(backup, backupFileName());
      setDataNote(`Backup downloaded: ${countRows(backup)} records.`);
    } catch (e) {
      setDataNote(e instanceof Error ? e.message : "The backup could not be made.");
    }
    setDataBusy(false);
  };

  const restore = async () => {
    if (!restoreFile) return;
    setDataBusy(true);
    try {
      const incoming = parseBackup(await restoreFile.text());
      // Keep a copy of what is about to be replaced.
      downloadJson(await exportBackup(), backupFileName("journal-before-restore"));
      await restoreBackup(incoming, setDataNote);
      await ledger.reload();
      setDataNote(`Restored ${countRows(incoming)} records. A copy of what was here before was downloaded first.`);
      setRestoreFile(null);
    } catch (e) {
      setDataNote(`${e instanceof Error ? e.message : "The restore stopped."} If it stopped part way, restore the same file again.`);
    }
    setDataBusy(false);
  };

  const addCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    if (await ledger.addCategory(newCategory)) setNewCategory("");
  };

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
        <p className="muted">Every entry belongs to an area. Deleting an area keeps its entries, with no area. Untick “Ask for purpose and activity” where you want a plain list, such as Personal.</p>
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

      <TagSection
        kind="category"
        note="What is this work for? A purpose is what an entry's time serves, such as a campaign or a special project. An entry can have several. Deleting one removes it from its entries; the entries stay."
      />
      <TagSection
        kind="subcategory"
        note="Which of my duties is this? A part of your job belongs to one area, such as Major gifts inside Work. It is offered only on entries in that area, and an entry can have several. Every list and report can be narrowed to one."
      />
      <TagSection
        kind="tag"
        note="What was I doing? An activity is the kind of work it was, such as donor contact or writing. An entry can have several. Deleting one removes it from its entries; the entries stay."
      />

      <section aria-labelledby="expenses-h">
        <h2 id="expenses-h">Expenses</h2>
        <label className="field narrow">
          <span>Mileage rate ($ per mile)</span>
          <input type="text" inputMode="decimal" placeholder="0.70" value={rate} onChange={(e) => setRate(e.target.value)} onBlur={() => void saveRate()} />
        </label>
        <p className="muted small note" role="status">
          {rateNote ?? "You set this. Check the current rate with your finance office."}
        </p>
        <h3>Expense categories</h3>
        <ul className="list">
          {ledger.categories.map((c) => (
            <CategoryRow key={c.id} category={c} />
          ))}
        </ul>
        <form className="area-add" onSubmit={addCategory}>
          <label className="field grow">
            <span>New category</span>
            <input type="text" value={newCategory} maxLength={60} onChange={(e) => setNewCategory(e.target.value)} />
          </label>
          <button className="btn primary" type="submit" disabled={!newCategory.trim()}>
            Add
          </button>
        </form>
      </section>

      <section aria-labelledby="data-h">
        <h2 id="data-h">Your data</h2>
        <p className="muted">A backup is one file holding every entry, step, time block, purpose, activity and expense line. Photo files stay in storage and are not in the file.</p>
        <button className="btn" disabled={dataBusy} onClick={() => void backUp()}>
          Download a backup
        </button>
        <h3>Restore from a backup</h3>
        <p className="muted">Restoring replaces everything in the journal with the file's contents. A copy of the current journal is downloaded first.</p>
        <label className="field">
          <span>Backup file</span>
          <input type="file" accept="application/json,.json" onChange={(e) => setRestoreFile(e.target.files?.[0] ?? null)} />
        </label>
        {restoreFile && (
          <button className="btn danger gap-top" disabled={dataBusy} onClick={() => void restore()}>
            Replace my journal with {restoreFile.name}
          </button>
        )}
        {dataNote && (
          <p className="muted small note" role="status">
            {dataNote}
          </p>
        )}
      </section>

      <ConnectedApps />

      <section aria-labelledby="account-h">
        <h2 id="account-h">Account</h2>
        <div className="card pad account">
          <span className="muted">Signed in as {email}</span>
          <button className="btn" onClick={() => void supabase.auth.signOut()}>
            Sign out
          </button>
        </div>
        <p className="muted small">ClearView Journal · Phase 7</p>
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
      <label className="area-asks">
        <input type="checkbox" checked={area.asks_purpose !== false} onChange={(e) => void ledger.updateArea(area.id, { asks_purpose: e.target.checked })} />
        <span>
          Ask for purpose and activity<span className="sr-only"> in {area.name}</span>
        </span>
      </label>
    </li>
  );
}

function TagSection({ kind, note }: { kind: TagKind; note: string }) {
  const ledger = useLedger();
  const [name, setName] = useState("");
  const [areaId, setAreaId] = useState(ledger.areas[0]?.id ?? "");
  const list = ledger.tags.filter((t) => t.kind === kind);
  const usage = tagUsage(ledger.links);
  const { title, one } = KIND_WORDS[kind];
  const headingId = `${kind === "category" ? "categories" : kind === "subcategory" ? "subcategories" : "tags"}-h`;
  const taken = ledger.tags.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
  const colors: Record<TagKind, AreaColor> = { category: "primary", subcategory: "violet", tag: "sky" };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || taken) return;
    if (await ledger.addTag(name, colors[kind], kind, areaId || null)) setName("");
  };

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      <p className="muted">{note}</p>
      {list.length === 0 ? (
        <p className="empty">No {title.toLowerCase()} yet.</p>
      ) : (
        <ul className="list">
          {list.map((t) => (
            <TagRow key={t.id} tag={t} uses={usage.get(t.id) ?? 0} />
          ))}
        </ul>
      )}
      <form className="quick gap-top" onSubmit={(e) => void add(e)}>
        <input type="text" aria-label={`New ${one} name`} placeholder={`Add ${KIND_WORDS[kind].a}…`} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        {kind === "subcategory" && (
          <select aria-label="Area the new part of my job belongs to" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
            {ledger.areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
        <button className="btn primary" type="submit" disabled={!name.trim() || Boolean(taken)}>
          Add
        </button>
      </form>
      {taken && name.trim() !== "" && (
        <p className="muted small note" role="status">
          “{taken.name}” is already {KIND_WORDS[taken.kind].a}.
        </p>
      )}
    </section>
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
      <input className="grow" type="text" aria-label={`Name of ${KIND_WORDS[tag.kind].one} ${tag.name}`} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={rename} />
      <span className="row-meta count">{uses}</span>
      {tag.kind === "subcategory" && (
        <select aria-label={`Area of ${tag.name}`} value={tag.area_id ?? ""} onChange={(e) => void ledger.updateTag(tag.id, { area_id: e.target.value || null })}>
          <option value="">Any area</option>
          {ledger.areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      )}
      <select aria-label={`Color of ${KIND_WORDS[tag.kind].one} ${tag.name}`} value={tag.color} onChange={(e) => void ledger.updateTag(tag.id, { color: e.target.value as AreaColor })}>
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
        <button className="icon-btn" aria-label={`Delete ${KIND_WORDS[tag.kind].one} ${tag.name}`} onClick={() => setConfirm(true)}>
          <Trash2 size={18} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

function CategoryRow({ category }: { category: ExpenseCategory }) {
  const ledger = useLedger();
  const [name, setName] = useState(category.name);
  const [confirm, setConfirm] = useState(false);
  const uses = ledger.expenses.filter((e) => e.category_id === category.id).length;

  const rename = () => {
    const next = name.trim();
    if (!next) return setName(category.name);
    if (next !== category.name) void ledger.updateCategory(category.id, next).then((ok) => !ok && setName(category.name));
  };

  return (
    <li className="row area-row padded">
      <input className="grow" type="text" aria-label={`Name of category ${category.name}`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onBlur={rename} />
      <span className="row-meta count">{uses}</span>
      {confirm ? (
        <button className="btn danger small" onClick={() => void ledger.deleteCategory(category.id)}>
          Confirm
        </button>
      ) : (
        <button className="icon-btn" aria-label={`Delete category ${category.name}`} onClick={() => setConfirm(true)}>
          <Trash2 size={18} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
