// Path: src/views/HealthView.tsx   Change type: NEW
// The health log: a one-minute check-in each day (pain in three areas, sleep, energy,
// mood, movement, food and drink), weight and waist, and the trends to show a doctor.
import { ChevronLeft, ChevronRight, Printer, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays, fmtLongDate, fmtShortDate, localDateStr } from "../lib/dates";
import {
  HEALTH_DAY_COLS, HealthDay, HealthMeasure, PAIN_AREAS, PAIN_LABELS, PAIN_LEVELS, PainArea, PainLevel, average, comparisonSentence,
  countLevels, datesEnding, emptyDay, isBlank, measureChange, numberOrNull, painStrip, recentAgainstBefore, signed, weeklyRows,
} from "../lib/health";
import { supabase } from "../lib/supabase";

type Tab = "checkin" | "trends" | "measures";
const TABS: { tab: Tab; label: string }[] = [
  { tab: "checkin", label: "Check-in" },
  { tab: "trends", label: "Trends" },
  { tab: "measures", label: "Weight and waist" },
];
/** How far back the screen loads: enough for a 90-day trend and the two-week comparison before it. */
const LOAD_DAYS = 120;
const SCALE = [1, 2, 3, 4, 5];

export default function HealthView({ onBack }: { onBack: () => void }) {
  const today = localDateStr();
  const [tab, setTab] = useState<Tab>("checkin");
  const [days, setDays] = useState<HealthDay[] | null>(null);
  const [measures, setMeasures] = useState<HealthMeasure[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    const since = addDays(localDateStr(), -LOAD_DAYS);
    const [dayRows, measureRows] = await Promise.all([
      supabase.from("health_days").select(HEALTH_DAY_COLS).gte("day", since).order("day"),
      supabase.from("health_measures").select("id,measured_on,weight,waist").order("measured_on", { ascending: false }),
    ]);
    if (dayRows.error || measureRows.error) {
      setProblem("The health log could not be loaded. Check your connection and try again.");
      setDays([]);
      return;
    }
    setProblem(null);
    setDays(dayRows.data as HealthDay[]);
    setMeasures(measureRows.data as HealthMeasure[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="today health">
      <header className="day-head no-print">
        <div>
          <div className="eyebrow">How you are doing</div>
          <h1>Health</h1>
        </div>
        <button className="btn small" onClick={onBack}>
          <ChevronLeft size={18} aria-hidden="true" /> Back
        </button>
      </header>

      <div className="segmented three block no-print" role="group" aria-label="Health view">
        {TABS.map((t) => (
          <button key={t.tab} className={tab === t.tab ? "seg on" : "seg"} aria-pressed={tab === t.tab} onClick={() => setTab(t.tab)}>
            {t.label}
          </button>
        ))}
      </div>

      {problem && (
        <p className="card pad" role="alert">
          {problem}
        </p>
      )}
      {days === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          {tab === "checkin" && <CheckIn today={today} days={days} onSaved={load} />}
          {tab === "trends" && <Trends today={today} days={days} measures={measures} />}
          {tab === "measures" && <Measures today={today} measures={measures} onChanged={load} />}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------
// The daily check-in
// ---------------------------------------------------------------

interface Form {
  pain: Record<PainArea, PainLevel | null>;
  sleep: string;
  rested: string;
  energy: string;
  mood: string;
  movement: string;
  sitting: boolean;
  food: string;
  drinks: string;
  water: string;
  note: string;
}

const text = (n: number | null) => (n === null ? "" : String(n));

function toForm(d: HealthDay): Form {
  return {
    pain: { pain_liver: d.pain_liver, pain_kidneys: d.pain_kidneys, pain_back: d.pain_back },
    sleep: text(d.sleep_hours), rested: text(d.rested), energy: text(d.energy), mood: text(d.mood),
    movement: text(d.movement_minutes), sitting: d.long_sitting === true, food: d.food_note ?? "",
    drinks: text(d.alcohol_drinks), water: text(d.water_glasses), note: d.note ?? "",
  };
}

function CheckIn({ today, days, onSaved }: { today: string; days: HealthDay[]; onSaved: () => Promise<void> }) {
  const [day, setDay] = useState(today);
  const saved = useMemo(() => days.find((d) => d.day === day) ?? null, [days, day]);
  const [form, setForm] = useState<Form>(() => toForm(saved ?? emptyDay(day)));
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Show what is saved for the day in view whenever the day or the saved rows change.
  useEffect(() => {
    setForm(toForm(saved ?? emptyDay(day)));
  }, [saved, day]);

  const go = (to: string) => {
    setStatus(null);
    setDay(to);
  };

  const save = async () => {
    const row: HealthDay = {
      day,
      ...form.pain,
      sleep_hours: numberOrNull(form.sleep, 0, 24),
      rested: numberOrNull(form.rested, 1, 5, true),
      energy: numberOrNull(form.energy, 1, 5, true),
      mood: numberOrNull(form.mood, 1, 5, true),
      movement_minutes: numberOrNull(form.movement, 0, 1440, true),
      long_sitting: form.sitting,
      food_note: form.food.trim() || null,
      alcohol_drinks: numberOrNull(form.drinks, 0, 50, true),
      water_glasses: numberOrNull(form.water, 0, 50, true),
      note: form.note.trim() || null,
    };
    if (isBlank(row) && !saved) return setStatus("Nothing to save yet. Choose a pain level or fill in a line.");
    setBusy(true);
    const { error } = await supabase.from("health_days").upsert(row, { onConflict: "user_id,day" });
    setBusy(false);
    if (error) return setStatus("That could not be saved. Please try again.");
    await onSaved();
    setStatus(`Saved for ${fmtLongDate(day)}.`);
  };

  const select = (label: string, key: "rested" | "energy" | "mood", low: string, high: string) => (
    <label className="field half">
      <span>{label}</span>
      <select value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>
        <option value="">Not set</option>
        {SCALE.map((n) => (
          <option key={n} value={n}>
            {n === 1 ? `1 · ${low}` : n === 5 ? `5 · ${high}` : n}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <>
      <div className="health-day">
        <button className="btn small" aria-label="Previous day" onClick={() => go(addDays(day, -1))}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <label className="field grow">
          <span>Day</span>
          <input type="date" value={day} max={today} onChange={(e) => e.target.value && e.target.value <= today && go(e.target.value)} />
        </label>
        <button className="btn small" aria-label="Next day" disabled={day >= today} onClick={() => go(addDays(day, 1))}>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      <p className="muted small">{saved ? `${fmtLongDate(day)} · already logged; change anything and save again.` : `${fmtLongDate(day)} · not logged yet.`}</p>

      <section aria-labelledby="pain-h">
        <h2 id="pain-h">Pain: the worst it got today</h2>
        <div className="card pad health-pain">
          {PAIN_AREAS.map((area) => (
            <div key={area.key} className="pain-row">
              <span className="pain-name" id={`${area.key}-l`}>
                {area.label}
              </span>
              <div className="segmented pain" role="group" aria-labelledby={`${area.key}-l`}>
                {PAIN_LEVELS.map((level) => (
                  <button
                    key={level}
                    className={form.pain[area.key] === level ? `seg on pain-${level}` : "seg"}
                    aria-pressed={form.pain[area.key] === level}
                    aria-label={`${area.label} pain ${PAIN_LABELS[level]}`}
                    onClick={() => setForm({ ...form, pain: { ...form.pain, [area.key]: form.pain[area.key] === level ? null : level } })}
                  >
                    {PAIN_LABELS[level]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="rest-h">
        <h2 id="rest-h">Sleep, energy and mood</h2>
        <div className="card pad field-row">
          <label className="field half">
            <span>Hours slept</span>
            <input type="number" inputMode="decimal" min={0} max={24} step={0.5} value={form.sleep} onChange={(e) => setForm({ ...form, sleep: e.target.value })} />
          </label>
          {select("Rested", "rested", "Worn out", "Fully rested")}
          {select("Energy", "energy", "Very low", "High")}
          {select("Mood", "mood", "Low", "Good")}
        </div>
      </section>

      <section aria-labelledby="move-h">
        <h2 id="move-h">Movement</h2>
        <div className="card pad field-row">
          <label className="field half">
            <span>Minutes walking or exercising</span>
            <input type="number" inputMode="numeric" min={0} max={1440} value={form.movement} onChange={(e) => setForm({ ...form, movement: e.target.value })} />
          </label>
          <label className="check-row">
            <input type="checkbox" checked={form.sitting} onChange={(e) => setForm({ ...form, sitting: e.target.checked })} />
            <span>Sat for a long stretch today</span>
          </label>
        </div>
      </section>

      <section aria-labelledby="food-h">
        <h2 id="food-h">Food and drink</h2>
        <div className="card pad field-row">
          <label className="field half">
            <span>Alcoholic drinks</span>
            <input type="number" inputMode="numeric" min={0} max={50} value={form.drinks} onChange={(e) => setForm({ ...form, drinks: e.target.value })} />
          </label>
          <label className="field half">
            <span>Glasses of water</span>
            <input type="number" inputMode="numeric" min={0} max={50} value={form.water} onChange={(e) => setForm({ ...form, water: e.target.value })} />
          </label>
          <label className="field full">
            <span>Food note</span>
            <input type="text" maxLength={1000} placeholder="Such as a heavy or late meal" value={form.food} onChange={(e) => setForm({ ...form, food: e.target.value })} />
          </label>
          <label className="field full">
            <span>Anything else about today</span>
            <textarea rows={2} maxLength={2000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </label>
        </div>
      </section>

      <div className="health-save">
        <button className="btn primary" disabled={busy} onClick={() => void save()}>
          {saved ? "Save the changes" : "Save the check-in"}
        </button>
        {status && (
          <span className="muted small" role="status">
            {status}
          </span>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------
// Trends, and the page to print for a doctor
// ---------------------------------------------------------------

const hours = (n: number | null) => (n === null ? "—" : `${n.toFixed(1)} h`);

function Trends({ today, days, measures }: { today: string; days: HealthDay[]; measures: HealthMeasure[] }) {
  const [span, setSpan] = useState<30 | 90>(30);
  const [showDays, setShowDays] = useState(false);
  const dates = useMemo(() => datesEnding(today, span), [today, span]);
  const logged = useMemo(
    () => days.filter((d) => d.day >= dates[0] && d.day <= today && !isBlank(d)).sort((a, b) => (a.day < b.day ? -1 : 1)),
    [days, dates, today],
  );
  const weeks = useMemo(() => weeklyRows(days, dates), [days, dates]);
  const weight = measureChange(measures, "weight");
  const waist = measureChange(measures, "waist");

  if (days.every(isBlank)) {
    return <div className="card pad muted">Nothing is logged yet. Trends appear here after your first check-in.</div>;
  }

  return (
    <div className="health-trends">
      <div className="health-tools no-print">
        <div className="segmented two block" role="group" aria-label="How far back">
          <button className={span === 30 ? "seg on" : "seg"} aria-pressed={span === 30} onClick={() => setSpan(30)}>
            Last 30 days
          </button>
          <button className={span === 90 ? "seg on" : "seg"} aria-pressed={span === 90} onClick={() => setSpan(90)}>
            Last 90 days
          </button>
        </div>
        <button className="btn" onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" /> Print for my doctor
        </button>
      </div>

      <div className="print-only health-print-head">
        <h1>Health log</h1>
        <p>
          {fmtLongDate(dates[0])} to {fmtLongDate(today)} · {logged.length} of {span} days logged
        </p>
      </div>

      <section aria-labelledby="strip-h">
        <h2 id="strip-h">Pain, day by day</h2>
        <div className="card pad">
          {PAIN_AREAS.map((area) => {
            const levels = painStrip(days, area.key, dates);
            const counts = countLevels(levels);
            return (
              <div key={area.key} className="strip-block">
                <div className="strip-title">
                  <strong>{area.label}</strong>
                  <span className="muted small">
                    None {counts.none} · Small {counts.small} · Medium {counts.medium} · Large {counts.large} · Not logged {counts.notLogged}
                  </span>
                </div>
                <div className="strip" role="img" aria-label={`${area.label} pain over the last ${span} days: none on ${counts.none}, small on ${counts.small}, medium on ${counts.medium}, large on ${counts.large}, not logged on ${counts.notLogged}`}>
                  {levels.map((level, i) => (
                    <span key={dates[i]} className={`cell ${level ? `pain-${level}` : "pain-blank"}`} title={`${fmtShortDate(dates[i])}: ${level ? PAIN_LABELS[level] : "Not logged"}`} />
                  ))}
                </div>
                <p className="muted small strip-compare">{comparisonSentence(area.label, recentAgainstBefore(days, area.key, today))}</p>
              </div>
            );
          })}
          <div className="strip-key muted small" aria-hidden="true">
            {fmtShortDate(dates[0])}
            <span className="key-items">
              {PAIN_LEVELS.map((level) => (
                <span key={level} className="key-item">
                  <span className={`cell pain-${level}`} /> {PAIN_LABELS[level]}
                </span>
              ))}
              <span className="key-item">
                <span className="cell pain-blank" /> Not logged
              </span>
            </span>
            {fmtShortDate(today)}
          </div>
        </div>
      </section>

      <section aria-labelledby="weeks-h">
        <h2 id="weeks-h">Week by week</h2>
        <p className="muted small">Liver, Kidneys and Back show the number of days the pain was Medium or Large.</p>
        <div className="table-scroll">
          <table className="report-table">
            <thead>
              <tr>
                <th scope="col">Week of</th>
                <th scope="col">Days logged</th>
                {PAIN_AREAS.map((area) => (
                  <th key={area.key} scope="col">
                    {area.label}
                  </th>
                ))}
                <th scope="col">Average sleep</th>
                <th scope="col">Movement</th>
                <th scope="col">Alcoholic drinks</th>
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week.weekOf}>
                  <th scope="row">{fmtShortDate(week.weekOf)}</th>
                  <td>{week.daysLogged}</td>
                  {PAIN_AREAS.map((area) => (
                    <td key={area.key}>{week.daysLogged ? week.harder[area.key] : "—"}</td>
                  ))}
                  <td>{hours(week.avgSleep)}</td>
                  <td>{week.daysLogged ? `${week.movementMinutes} min` : "—"}</td>
                  <td>{week.daysLogged ? week.drinks : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          Over these {span} days: average sleep {hours(average(logged.map((d) => d.sleep_hours)))}, average energy{" "}
          {average(logged.map((d) => d.energy))?.toFixed(1) ?? "—"} of 5, average mood {average(logged.map((d) => d.mood))?.toFixed(1) ?? "—"} of 5.
        </p>
      </section>

      {(weight || waist) && (
        <section aria-labelledby="size-h">
          <h2 id="size-h">Weight and waist</h2>
          <div className="card pad">
            {weight && (
              <p>
                Weight: {weight.first.weight} lb on {fmtShortDate(weight.first.measured_on)}, {weight.latest.weight} lb on {fmtShortDate(weight.latest.measured_on)} (
                {signed(weight.change)} lb).
              </p>
            )}
            {waist && (
              <p>
                Waist: {waist.first.waist} in on {fmtShortDate(waist.first.measured_on)}, {waist.latest.waist} in on {fmtShortDate(waist.latest.measured_on)} (
                {signed(waist.change)} in).
              </p>
            )}
          </div>
        </section>
      )}

      <section aria-labelledby="days-h" className={showDays ? undefined : "print-only"}>
        <h2 id="days-h">Each day</h2>
        <div className="table-scroll">
          <table className="report-table">
            <thead>
              <tr>
                <th scope="col">Day</th>
                {PAIN_AREAS.map((area) => (
                  <th key={area.key} scope="col">
                    {area.label}
                  </th>
                ))}
                <th scope="col">Sleep</th>
                <th scope="col">Energy</th>
                <th scope="col">Mood</th>
                <th scope="col">Movement</th>
                <th scope="col">Drinks</th>
                <th scope="col">Water</th>
                <th scope="col">Notes</th>
              </tr>
            </thead>
            <tbody>
              {[...logged].reverse().map((d) => (
                <tr key={d.day}>
                  <th scope="row">{fmtShortDate(d.day)}</th>
                  {PAIN_AREAS.map((area) => (
                    <td key={area.key}>{d[area.key] ? PAIN_LABELS[d[area.key] as PainLevel] : "—"}</td>
                  ))}
                  <td>{hours(d.sleep_hours)}</td>
                  <td>{d.energy ?? "—"}</td>
                  <td>{d.mood ?? "—"}</td>
                  <td>
                    {d.movement_minutes === null ? "—" : `${d.movement_minutes} min`}
                    {d.long_sitting ? " · long sitting" : ""}
                  </td>
                  <td>{d.alcohol_drinks ?? "—"}</td>
                  <td>{d.water_glasses ?? "—"}</td>
                  <td>{[d.food_note, d.note].filter(Boolean).join(" · ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <button className="btn no-print" onClick={() => setShowDays(!showDays)}>
        {showDays ? "Hide each day" : "Show each day"}
      </button>
      <p className="muted small no-print">The printed page always includes each day. These are your own notes of how you felt; your doctor's tests measure the rest.</p>
    </div>
  );
}

// ---------------------------------------------------------------
// Weight and waist
// ---------------------------------------------------------------

function Measures({ today, measures, onChanged }: { today: string; measures: HealthMeasure[]; onChanged: () => Promise<void> }) {
  const [date, setDate] = useState(today);
  const [weight, setWeight] = useState("");
  const [waist, setWaist] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  const add = async () => {
    const row = { measured_on: date, weight: numberOrNull(weight, 1, 1499), waist: numberOrNull(waist, 1, 149) };
    if (row.weight === null && row.waist === null) return setStatus("Enter a weight, a waist measurement, or both.");
    const { error } = await supabase.from("health_measures").upsert(row, { onConflict: "user_id,measured_on" });
    if (error) return setStatus("That could not be saved. Please try again.");
    setWeight("");
    setWaist("");
    await onChanged();
    setStatus(`Saved for ${fmtLongDate(date)}.`);
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("health_measures").delete().eq("id", id);
    setConfirming(null);
    if (error) return setStatus("That could not be removed. Please try again.");
    await onChanged();
    setStatus("Measurement removed.");
  };

  return (
    <>
      <p className="muted">Once a week is plenty. Use the same morning each week so the numbers compare fairly.</p>
      <div className="card pad field-row">
        <label className="field half">
          <span>Date</span>
          <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <label className="field half">
          <span>Weight (lb)</span>
          <input type="number" inputMode="decimal" min={1} step={0.1} value={weight} onChange={(e) => setWeight(e.target.value)} />
        </label>
        <label className="field half">
          <span>Waist (in)</span>
          <input type="number" inputMode="decimal" min={1} step={0.1} value={waist} onChange={(e) => setWaist(e.target.value)} />
        </label>
        <button className="btn primary" onClick={() => void add()}>
          Save the measurement
        </button>
      </div>
      {status && (
        <p className="muted small note" role="status">
          {status}
        </p>
      )}
      {measures.length === 0 ? (
        <div className="card pad muted">No measurements yet.</div>
      ) : (
        <ul className="list spaced">
          {measures.map((m) => (
            <li key={m.id} className="row measure-row">
              <span className="grow">
                <strong>{fmtLongDate(m.measured_on)}</strong>
                <span className="muted small app-meta">
                  {[m.weight !== null ? `${m.weight} lb` : null, m.waist !== null ? `${m.waist} in waist` : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              {confirming === m.id ? (
                <>
                  <button className="btn" onClick={() => setConfirming(null)}>
                    Keep
                  </button>
                  <button className="btn danger" onClick={() => void remove(m.id)}>
                    Remove
                  </button>
                </>
              ) : (
                <button className="icon-btn" aria-label={`Remove the measurement for ${fmtLongDate(m.measured_on)}`} onClick={() => setConfirming(m.id)}>
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
