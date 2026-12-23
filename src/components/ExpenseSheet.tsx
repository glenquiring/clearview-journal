// Path: src/components/ExpenseSheet.tsx   Change type: REPLACEMENT (Phase 6: prefilled lines; read a photo with Claude)
// Create or edit one expense line: an amount, or miles at a rate.

import { Camera, Sparkles, Trash2, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { callCapture, normalizeReceipt, toBase64 } from "../lib/capture";
import { addDays, fmtShortDate, localDateStr } from "../lib/dates";
import { centsToDecimal, fmtMoney, fmtRate, mileageCents, parseMoney, parsePositive } from "../lib/expenses";
import { commitmentDate } from "../lib/ledger";
import { photoProblem, preparePhoto } from "../lib/photo";
import { ExpenseInput, useLedger } from "../lib/store";
import { ExpensePhoto, ExpenseStatus, PAID_WITH_LABELS, PaidWith, STATUS_LABELS } from "../lib/types";

export type ExpenseTarget =
  | {
      mode: "new";
      mileage?: boolean;
      day?: string;
      commitmentId?: string;
      areaId?: string | null;
      /** Values to start with, as typed text, for example from Claude capture. */
      prefill?: { payee?: string; amount?: string; miles?: string; categoryId?: string };
    }
  | { mode: "edit"; id: string };

const PAID_WITH: PaidWith[] = ["own_card", "own_cash", "org_card"];
const STATUSES: ExpenseStatus[] = ["to_submit", "submitted", "reimbursed"];
/** Entries dated within this many days of the expense are offered for linking. */
const LINK_WINDOW_DAYS = 14;

export default function ExpenseSheet({ target, onClose }: { target: ExpenseTarget; onClose: () => void }) {
  const ledger = useLedger();
  const existing = target.mode === "edit" ? ledger.expenses.find((e) => e.id === target.id) : undefined;
  const fresh = target.mode === "new" ? target : undefined;
  const mileageCategory = ledger.categories.find((c) => c.name.toLowerCase() === "mileage");

  const [isMileage, setIsMileage] = useState(existing ? existing.miles !== null : Boolean(fresh?.mileage));
  const [date, setDate] = useState(existing?.spent_on ?? fresh?.day ?? localDateStr());
  const [payee, setPayee] = useState(existing?.payee ?? fresh?.prefill?.payee ?? "");
  const [amount, setAmount] = useState(existing?.amount_cents ? centsToDecimal(existing.amount_cents) : (fresh?.prefill?.amount ?? ""));
  const [miles, setMiles] = useState(existing?.miles ? String(existing.miles) : (fresh?.prefill?.miles ?? ""));
  // A saved mileage line keeps the rate it was entered at; a new one starts from Settings.
  const [rate, setRate] = useState(String(existing?.rate_per_mile ?? ledger.settings.mileage_rate ?? ""));
  const [categoryId, setCategoryId] = useState(
    existing ? (existing.category_id ?? "") : (fresh?.prefill?.categoryId ?? (fresh?.mileage ? (mileageCategory?.id ?? "") : "")),
  );
  const [areaId, setAreaId] = useState(existing ? (existing.area_id ?? "") : (fresh?.areaId ?? ledger.defaultAreaId ?? ""));
  const [commitmentId, setCommitmentId] = useState(existing?.commitment_id ?? fresh?.commitmentId ?? "");
  const [paidWith, setPaidWith] = useState<PaidWith>(existing?.paid_with ?? "own_card");
  const [status, setStatus] = useState<ExpenseStatus>(existing?.status ?? "to_submit");
  const [note, setNote] = useState(existing?.note ?? "");
  const [pending, setPending] = useState<File[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Entries near the expense's date, plus whatever it is already linked to.
  const linkable = useMemo(() => {
    if (!date) return [];
    const from = addDays(date, -LINK_WINDOW_DAYS);
    const to = addDays(date, LINK_WINDOW_DAYS);
    return ledger.commitments
      .map((c) => ({ c, day: commitmentDate(c, ledger.blocks) }))
      .filter(({ c, day }) => c.id === commitmentId || (c.kind !== "milestone" && day >= from && day <= to))
      .sort((a, b) => b.day.localeCompare(a.day) || a.c.title.localeCompare(b.c.title));
  }, [ledger.commitments, ledger.blocks, date, commitmentId]);

  if (target.mode === "edit" && !existing) return null;

  const photos = existing ? ledger.photos.filter((p) => p.expense_id === existing.id) : [];
  const milesValue = parsePositive(miles, 1);
  const rateValue = parsePositive(rate, 4);
  const mileageTotal = milesValue && rateValue ? mileageCents(milesValue, rateValue) : null;

  const chooseMileage = (on: boolean) => {
    setIsMileage(on);
    if (on && !categoryId && mileageCategory) setCategoryId(mileageCategory.id);
  };

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      const problem = photoProblem(file);
      if (problem) {
        setFormError(problem);
        continue;
      }
      if (existing) await ledger.uploadPhoto(existing.id, file);
      else setPending((list) => [...list, file]);
    }
  };

  /** Asks Claude to read the first waiting photo and fills in only the fields still empty. */
  const readPhoto = async () => {
    const file = pending.find((f) => f.type.startsWith("image/"));
    if (!file) return;
    setReading(true);
    setReadNote(null);
    setFormError(null);
    try {
      const prepared = await preparePhoto(file);
      const raw = await callCapture({
        mode: "receipt",
        image: await toBase64(prepared.blob),
        media_type: prepared.mimeType,
        categories: ledger.categories.map((c) => c.name),
      });
      const found = normalizeReceipt(raw, ledger.categories);
      if (!found) {
        setReadNote("Claude couldn't read that photo. Fill it in by hand.");
      } else {
        if (!payee.trim() && found.payee) setPayee(found.payee);
        if (!amount.trim() && found.amountCents) setAmount(centsToDecimal(found.amountCents));
        if (!categoryId && found.categoryId) setCategoryId(found.categoryId);
        if (found.day) setDate(found.day);
        setReadNote("Filled in from the photo. Check each value before saving.");
      }
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "The photo couldn't be read.");
    }
    setReading(false);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!date) return setFormError("Pick the date.");
    if (!payee.trim()) return setFormError(isMileage ? "Describe the trip." : "Say who was paid.");
    const cents = parseMoney(amount);
    if (!isMileage && cents === null) return setFormError("Enter the amount, like 42.50.");
    if (isMileage && milesValue === null) return setFormError("Enter the miles, like 24 or 24.5.");
    if (isMileage && rateValue === null) return setFormError("Enter the rate per mile, like 0.70.");
    const input: ExpenseInput = {
      spent_on: date,
      payee,
      category_id: categoryId || null,
      area_id: areaId || null,
      commitment_id: commitmentId || null,
      paid_with: paidWith,
      amount_cents: isMileage ? null : cents,
      miles: isMileage ? milesValue : null,
      rate_per_mile: isMileage ? rateValue : null,
      status,
      note,
    };
    setFormError(null);
    setBusy(true);
    // The first rate entered becomes the rate in Settings.
    if (isMileage && rateValue !== null && ledger.settings.mileage_rate === null) await ledger.setMileageRate(rateValue);
    if (existing) {
      const ok = await ledger.updateExpense(existing.id, input);
      setBusy(false);
      if (ok) onClose();
      return;
    }
    const saved = await ledger.addExpense(input);
    if (saved) for (const file of pending) await ledger.uploadPhoto(saved.id, file);
    setBusy(false);
    if (saved) onClose();
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="expense-title">
        <div className="sheet-head">
          <h2 id="expense-title">{existing ? "Expense" : "New expense"}</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={save} className="sheet-body">
          <div className="segmented two" role="group" aria-label="Kind of expense">
            <button type="button" className={!isMileage ? "seg on" : "seg"} aria-pressed={!isMileage} onClick={() => chooseMileage(false)}>
              Amount paid
            </button>
            <button type="button" className={isMileage ? "seg on" : "seg"} aria-pressed={isMileage} onClick={() => chooseMileage(true)}>
              Mileage
            </button>
          </div>

          <div className="field-row">
            <label className="field half">
              <span>Date</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            {isMileage ? (
              <>
                <label className="field half">
                  <span>Miles</span>
                  <input type="text" inputMode="decimal" placeholder="24" value={miles} onChange={(e) => setMiles(e.target.value)} />
                </label>
                <label className="field half">
                  <span>Rate per mile ($)</span>
                  <input type="text" inputMode="decimal" placeholder="0.70" value={rate} onChange={(e) => setRate(e.target.value)} />
                </label>
              </>
            ) : (
              <label className="field half">
                <span>Amount ($)</span>
                <input type="text" inputMode="decimal" placeholder="42.50" value={amount} autoFocus={!existing} onChange={(e) => setAmount(e.target.value)} />
              </label>
            )}
          </div>
          {isMileage && (
            <p className="muted small note" role="status">
              {mileageTotal !== null
                ? `${milesValue} miles at $${fmtRate(rateValue as number)} comes to ${fmtMoney(mileageTotal)}. The rate is saved with this line.`
                : "The total is worked out from miles and rate."}
            </p>
          )}

          <label className="field">
            <span>{isMileage ? "Trip" : "Paid to"}</span>
            <input type="text" value={payee} maxLength={200} placeholder={isMileage ? "Santa Maria round trip" : ""} onChange={(e) => setPayee(e.target.value)} />
          </label>

          <div className="field-row">
            <label className="field half">
              <span>Category</span>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">No category</option>
                {ledger.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field half">
              <span>Area</span>
              <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
                <option value="">No area</option>
                {ledger.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="field-row">
            <label className="field half">
              <span>Paid with</span>
              <select value={paidWith} onChange={(e) => setPaidWith(e.target.value as PaidWith)}>
                {PAID_WITH.map((p) => (
                  <option key={p} value={p}>
                    {PAID_WITH_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
            {paidWith !== "org_card" && (
              <label className="field half">
                <span>Reimbursement</span>
                <select value={status} onChange={(e) => setStatus(e.target.value as ExpenseStatus)}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {paidWith === "org_card" && <p className="muted small note">Recorded only. Organization-card lines are never counted as owed to you.</p>}

          <label className="field">
            <span>Linked entry</span>
            <select value={commitmentId} onChange={(e) => setCommitmentId(e.target.value)}>
              <option value="">Not linked</option>
              {linkable.map(({ c, day }) => (
                <option key={c.id} value={c.id}>
                  {fmtShortDate(day)} · {c.title}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Note</span>
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>

          <section className="time-box" aria-label="Photos of the paper receipt">
            <div className="time-head">
              <span>Photos of the paper receipt</span>
              <span>{photos.length + pending.length || "None"}</span>
            </div>
            {photos.map((p) => (
              <PhotoRow key={p.id} photo={p} />
            ))}
            {pending.map((file, i) => (
              <div key={`${file.name}-${i}`} className="time-row">
                <span>{file.name || "Photo"} (saved with the expense)</span>
                <button type="button" className="icon-btn" aria-label={`Remove ${file.name || "photo"}`} onClick={() => setPending((list) => list.filter((_, n) => n !== i))}>
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              </div>
            ))}
            {!existing && !isMileage && pending.some((f) => f.type.startsWith("image/")) && (
              <button type="button" className="btn small gap-top" disabled={reading} onClick={() => void readPhoto()}>
                <Sparkles size={16} aria-hidden="true" /> {reading ? "Reading…" : "Fill in from the photo with Claude"}
              </button>
            )}
            {readNote && (
              <p className="muted small note" role="status">
                {readNote}
              </p>
            )}
            <label className="btn small file-btn">
              <Camera size={16} aria-hidden="true" /> Add a photo or PDF
              <input
                className="sr-only"
                type="file"
                accept="image/*,application/pdf"
                multiple
                onChange={(e) => {
                  void addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </section>

          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}

          <div className="sheet-actions">
            <button className="btn primary grow" type="submit" disabled={busy}>
              {busy ? "Saving…" : existing ? "Save changes" : "Add expense"}
            </button>
            {existing &&
              (confirmDelete ? (
                <button
                  type="button"
                  className="btn danger"
                  onClick={async () => {
                    if (await ledger.deleteExpense(existing.id)) onClose();
                  }}
                >
                  Confirm delete
                </button>
              ) : (
                <button type="button" className="btn" onClick={() => setConfirmDelete(true)}>
                  <Trash2 size={16} aria-hidden="true" /> Delete
                </button>
              ))}
          </div>
        </form>
      </div>
    </div>
  );
}

/** One stored photo: a small preview that opens full size, and a remove button. */
function PhotoRow({ photo }: { photo: ExpensePhoto }) {
  const ledger = useLedger();
  const [url, setUrl] = useState<string | null>(null);
  const isImage = photo.mime_type.startsWith("image/");

  useEffect(() => {
    let live = true;
    void ledger.photoUrl(photo.storage_path).then((signed) => live && setUrl(signed));
    return () => {
      live = false;
    };
    // Fetched once per photo.
  }, [photo.storage_path]);

  return (
    <div className="time-row photo-row">
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="photo-link">
          {isImage ? <img src={url} alt={`Paper receipt: ${photo.file_name}`} /> : <span className="pill">PDF</span>}
          <span>{photo.file_name}</span>
        </a>
      ) : (
        <span>{photo.file_name}</span>
      )}
      <button type="button" className="icon-btn" aria-label={`Remove ${photo.file_name}`} onClick={() => void ledger.deletePhoto(photo)}>
        <Trash2 size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
