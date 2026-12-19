// Path: src/views/CaptureView.tsx   Change type: NEW
// Speak or type; Claude proposes entries; nothing is saved until confirmed.

import { ChevronLeft, Mic, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SheetTarget } from "../components/EntrySheet";
import { ExpenseTarget } from "../components/ExpenseSheet";
import { callCapture, CommitmentProposal, ExpenseProposal, normalizeItems, normalizeVisitNotes, Proposal, VisitNotes } from "../lib/capture";
import { addDays, combine, fmtShortDate, localDateStr } from "../lib/dates";
import { centsToDecimal, fmtMoney } from "../lib/expenses";
import { commitmentDate } from "../lib/ledger";
import { useLedger } from "../lib/store";
import { FLAG_LABELS, KIND_LABELS } from "../lib/types";

interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

/** Why the microphone stopped, in plain words. */
function micProblem(code: string): string {
  const fallback = " You can still type below, or use the microphone on your keyboard.";
  if (code === "not-allowed" || code === "service-not-allowed")
    return "The microphone is blocked for this site. Allow it in the browser's site settings (the icon beside the address), then try again." + fallback;
  if (code === "audio-capture") return "No microphone was found on this device." + fallback;
  if (code === "network") return "This browser couldn't reach its speech service." + fallback;
  if (code === "language-not-supported") return "This browser can't take dictation in this language." + fallback;
  return "Dictation isn't working in this browser." + fallback;
}

function newRecognizer(): Recognizer | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

interface Props {
  onBack: () => void;
  onEntry: (target: SheetTarget) => void;
  onExpense: (target: ExpenseTarget) => void;
  /** Words to start with, for example handed over from the command bar. */
  initialText?: string;
}

export default function CaptureView({ onBack, onEntry, onExpense, initialText = "" }: Props) {
  const ledger = useLedger();
  const today = localDateStr();
  const [mode, setMode] = useState<"entries" | "visit_notes">("entries");
  const [said, setSaid] = useState(initialText);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [proposals, setProposals] = useState<(Proposal & { key: number; on: boolean })[]>([]);
  const [visit, setVisit] = useState<VisitNotes | null>(null);
  const [stepsOn, setStepsOn] = useState<boolean[]>([]);
  const recognizer = useRef<Recognizer | null>(null);
  const canListen = useMemo(() => newRecognizer() !== null, []);

  // Recent and imminent appointments a visit note could belong to, newest first.
  const visits = useMemo(
    () =>
      ledger.commitments
        .filter((c) => c.kind === "appointment")
        .map((c) => ({ c, day: commitmentDate(c, ledger.blocks) }))
        .filter(({ day }) => day >= addDays(today, -14) && day <= addDays(today, 1))
        .sort((a, b) => b.day.localeCompare(a.day)),
    [ledger.commitments, ledger.blocks, today],
  );
  const [visitId, setVisitId] = useState("");
  const chosenVisit = visits.find((v) => v.c.id === visitId)?.c ?? visits[0]?.c;

  useEffect(() => () => recognizer.current?.stop(), []);

  const toggleMic = () => {
    if (listening) return recognizer.current?.stop();
    const r = newRecognizer();
    if (!r) return;
    r.lang = navigator.language || "en-US";
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (event) => {
      let heard = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) if (event.results[i].isFinal) heard += event.results[i][0].transcript;
      if (heard.trim()) setSaid((text) => `${text}${text && !text.endsWith(" ") ? " " : ""}${heard.trim()}`);
    };
    r.onend = () => setListening(false);
    r.onerror = (event) => {
      setListening(false);
      // "aborted" and "no-speech" are ordinary endings, not faults.
      if (event.error && event.error !== "aborted" && event.error !== "no-speech") setProblem(micProblem(event.error));
    };
    recognizer.current = r;
    setProblem(null);
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
      setProblem(micProblem(""));
    }
  };

  const sort = async () => {
    recognizer.current?.stop();
    setBusy(true);
    setProblem(null);
    setNote(null);
    try {
      const raw = await callCapture({ mode, text: said, areas: ledger.areas.map((a) => a.name), categories: ledger.categories.map((c) => c.name) });
      if (mode === "entries") {
        const found = normalizeItems(raw, ledger);
        setProposals(found.map((p, key) => ({ ...p, key, on: true })));
        if (found.length === 0) setProblem("Claude didn't find anything to add in that. Try saying it another way.");
      } else {
        const notes = normalizeVisitNotes(raw);
        setVisit(notes);
        setStepsOn(notes ? notes.nextSteps.map(() => true) : []);
        if (!notes) setProblem("Claude couldn't draft notes from that. Try again with a little more detail.");
      }
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Something went wrong.");
    }
    setBusy(false);
  };

  const areaName = (id: string | null) => ledger.areas.find((a) => a.id === id)?.name ?? "";

  const describe = (p: Proposal): { label: string; title: string; meta: string } => {
    if (p.type === "expense") {
      return {
        label: p.miles ? "Mileage" : "Expense",
        title: p.payee,
        meta: [p.day ? fmtShortDate(p.day) : "today", p.miles ? `${p.miles} miles` : fmtMoney(p.amountCents as number), ledger.categories.find((c) => c.id === p.categoryId)?.name, areaName(p.areaId)].filter(Boolean).join(" · "),
      };
    }
    const when = p.kind === "appointment" ? `${fmtShortDate(p.day as string)}, ${p.start} to ${p.end}` : p.day ? `${p.kind === "task" ? "due " : ""}${fmtShortDate(p.day)}` : "";
    return {
      label: KIND_LABELS[p.kind],
      title: p.title,
      meta: [when, p.person, p.location, areaName(p.areaId), p.flag ? FLAG_LABELS[p.flag] : ""].filter(Boolean).join(" · "),
    };
  };

  const saveCommitment = (p: CommitmentProposal) =>
    ledger.addCommitment({
      kind: p.kind,
      title: p.title,
      area_id: p.areaId ?? ledger.areas[0]?.id ?? null,
      person: p.person,
      location: p.location,
      due_date: p.kind === "appointment" ? null : p.day,
      priority_flag: p.flag,
      planned: p.kind === "appointment" && p.day && p.start && p.end ? { start: combine(p.day, p.start), end: combine(p.day, p.end) } : undefined,
    });

  const saveExpense = async (p: ExpenseProposal) => {
    const rate = ledger.settings.mileage_rate;
    if (p.miles && !rate) return false; // needs a rate; the user finishes it in the expense sheet
    return (
      (await ledger.addExpense({
        spent_on: p.day ?? today,
        payee: p.payee,
        category_id: p.categoryId,
        area_id: p.areaId ?? ledger.areas[0]?.id ?? null,
        commitment_id: null,
        paid_with: "own_card",
        amount_cents: p.amountCents,
        miles: p.miles,
        rate_per_mile: p.miles ? rate : null,
        status: "to_submit",
        note: null,
      })) !== null
    );
  };

  const addChosen = async () => {
    setBusy(true);
    let added = 0;
    const left: typeof proposals = [];
    for (const p of proposals) {
      const ok = p.on && (p.type === "commitment" ? await saveCommitment(p) : await saveExpense(p));
      if (ok) added += 1;
      else left.push(p);
    }
    setProposals(left);
    setNote(`Added ${added}.${left.some((p) => p.on) ? " The rest need a detail filled in: use Edit." : ""}`);
    if (left.length === 0) setSaid("");
    setBusy(false);
  };

  const edit = (p: Proposal & { key: number }) => {
    setProposals((list) => list.filter((x) => x.key !== p.key));
    if (p.type === "expense") {
      onExpense({ mode: "new", mileage: Boolean(p.miles), day: p.day ?? undefined, areaId: p.areaId, prefill: { payee: p.payee, amount: p.amountCents ? centsToDecimal(p.amountCents) : undefined, miles: p.miles ? String(p.miles) : undefined, categoryId: p.categoryId ?? undefined } });
    } else {
      onEntry({ mode: "new", kind: p.kind, title: p.title, day: p.day ?? undefined, prefill: { start: p.start ?? undefined, end: p.end ?? undefined, person: p.person ?? undefined, location: p.location ?? undefined, areaId: p.areaId ?? undefined, dueDate: p.day ?? undefined, flag: p.flag ?? undefined } });
    }
  };

  const saveVisit = async () => {
    if (!visit || !chosenVisit) return;
    setBusy(true);
    const stamped = `Visit notes, ${fmtShortDate(today)}:\n${visit.summary}`;
    const ok = await ledger.updateCommitment(chosenVisit.id, {
      kind: chosenVisit.kind,
      title: chosenVisit.title,
      area_id: chosenVisit.area_id,
      person: chosenVisit.person,
      location: chosenVisit.location,
      notes: chosenVisit.notes ? `${chosenVisit.notes}\n\n${stamped}` : stamped,
      due_date: chosenVisit.due_date,
      priority_flag: chosenVisit.priority_flag,
      delegated_to: chosenVisit.delegated_to,
    });
    let tasks = 0;
    if (ok) {
      for (const [i, step] of visit.nextSteps.entries()) {
        if (!stepsOn[i]) continue;
        if (await ledger.addCommitment({ kind: "task", title: step.title, area_id: chosenVisit.area_id, person: chosenVisit.person, due_date: step.dueDate })) tasks += 1;
      }
      setNote(`Saved to "${chosenVisit.title}"${tasks > 0 ? ` and added ${tasks} task${tasks === 1 ? "" : "s"}` : ""}.`);
      setVisit(null);
      setSaid("");
    }
    setBusy(false);
  };

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">Claude</div>
          <h1>Speak it in</h1>
        </div>
        <button className="btn small" onClick={onBack}>
          <ChevronLeft size={18} aria-hidden="true" /> Back
        </button>
      </header>

      <div className="segmented two block" role="group" aria-label="What to capture">
        <button className={mode === "entries" ? "seg on" : "seg"} aria-pressed={mode === "entries"} onClick={() => setMode("entries")}>
          Entries
        </button>
        <button className={mode === "visit_notes" ? "seg on" : "seg"} aria-pressed={mode === "visit_notes"} onClick={() => setMode("visit_notes")}>
          Visit notes
        </button>
      </div>

      {mode === "visit_notes" &&
        (visits.length === 0 ? (
          <p className="empty">No appointment in the last two weeks to attach notes to. Add the visit first.</p>
        ) : (
          <label className="field">
            <span>Which visit</span>
            <select value={chosenVisit?.id ?? ""} onChange={(e) => setVisitId(e.target.value)}>
              {visits.map(({ c, day }) => (
                <option key={c.id} value={c.id}>
                  {fmtShortDate(day)} · {c.title}
                </option>
              ))}
            </select>
          </label>
        ))}

      <div className="capture-top">
        {canListen && (
          <button className={listening ? "mic live" : "mic"} aria-label={listening ? "Stop listening" : "Start speaking"} aria-pressed={listening} onClick={toggleMic}>
            {listening ? <Square size={22} aria-hidden="true" /> : <Mic size={26} aria-hidden="true" />}
          </button>
        )}
        <p className="muted small note">
          {canListen ? (listening ? "Listening… tap to stop." : "Tap and talk, or type below.") : "Type below, or use the microphone on your keyboard."} What you say is sent
          to Anthropic to be sorted. Nothing is saved until you confirm.
        </p>
      </div>

      <label className="field">
        <span>{mode === "entries" ? "What you said" : "What happened at the visit"}</span>
        <textarea rows={5} value={said} maxLength={6000} onChange={(e) => setSaid(e.target.value)} />
      </label>
      <button className="btn primary" disabled={busy || !said.trim() || (mode === "visit_notes" && !chosenVisit)} onClick={() => void sort()}>
        {busy ? "Working…" : mode === "entries" ? "Sort it out" : "Draft the notes"}
      </button>

      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      {note && (
        <p className="banner" role="status">
          {note}
        </p>
      )}

      {mode === "entries" && proposals.length > 0 && (
        <section aria-label="What Claude found">
          <h2>Claude found {proposals.length}</h2>
          <div className="controls">
            {proposals.map((p) => {
              const d = describe(p);
              return (
                <div key={p.key} className="proposal">
                  <input type="checkbox" aria-label={`Add ${d.title}`} checked={p.on} onChange={() => setProposals((list) => list.map((x) => (x.key === p.key ? { ...x, on: !x.on } : x)))} />
                  <div className="row-text">
                    <span className="eyebrow">{d.label}</span>
                    <span className="row-title">{d.title}</span>
                    <span className="row-meta">{d.meta}</span>
                  </div>
                  <button className="btn small" onClick={() => edit(p)}>
                    Edit
                  </button>
                </div>
              );
            })}
            <button className="btn primary" disabled={busy || !proposals.some((p) => p.on)} onClick={() => void addChosen()}>
              Add {proposals.filter((p) => p.on).length}
            </button>
          </div>
        </section>
      )}

      {mode === "visit_notes" && visit && chosenVisit && (
        <section aria-label="Draft visit notes">
          <h2>Draft for “{chosenVisit.title}”</h2>
          <div className="controls">
            <label className="field">
              <span>Summary (edit freely)</span>
              <textarea rows={5} value={visit.summary} onChange={(e) => setVisit({ ...visit, summary: e.target.value })} />
            </label>
            {visit.nextSteps.map((step, i) => (
              <label key={`${step.title}-${i}`} className="proposal">
                <input type="checkbox" checked={stepsOn[i] ?? false} onChange={() => setStepsOn((list) => list.map((on, n) => (n === i ? !on : on)))} />
                <span className="row-text">
                  <span className="eyebrow">Becomes a task</span>
                  <span className="row-title regular">{step.title}</span>
                  <span className="row-meta">{step.dueDate ? `due ${fmtShortDate(step.dueDate)}` : "no date"}</span>
                </span>
              </label>
            ))}
            <button className="btn primary" disabled={busy || !visit.summary.trim()} onClick={() => void saveVisit()}>
              Save to the visit
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
