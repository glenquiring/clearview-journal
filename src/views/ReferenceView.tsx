// Path: src/views/ReferenceView.tsx   Change type: NEW
// Reference documents kept beside the journal, such as the current case
// document. Add a new one each year; earlier ones stay until removed.

import { ChevronLeft, ExternalLink, FileText, Trash2 } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { fmtShortDate, isoToLocalDate } from "../lib/dates";
import { addDocument, DOCUMENT_ACCEPT, documentProblem, documentUrl, fmtBytes, listDocuments, removeDocument } from "../lib/documents";
import { ReferenceDocument } from "../lib/types";

export default function ReferenceView({ onBack }: { onBack: () => void }) {
  const [docs, setDocs] = useState<ReferenceDocument[] | null>(null);
  const [title, setTitle] = useState("");
  const [period, setPeriod] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => {
    listDocuments()
      .then(setDocs)
      .catch((e: Error) => {
        setDocs([]);
        setProblem(e.message);
      });
  }, []);

  const fail = (e: unknown) => setProblem(e instanceof Error ? e.message : "Something went wrong.");

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (!file) return setProblem("Choose the file.");
    const bad = documentProblem(file);
    if (bad) return setProblem(bad);
    if (!title.trim()) return setProblem("Give the document a title.");
    setProblem(null);
    setBusy(true);
    try {
      const doc = await addDocument(file, title, period, note);
      setDocs((list) => [doc, ...(list ?? [])]);
      setMessage(`Added “${doc.title}”.`);
      setTitle("");
      setPeriod("");
      setNote("");
      setFile(null);
      setFileKey((k) => k + 1);
    } catch (err) {
      fail(err);
    }
    setBusy(false);
  };

  const open = async (doc: ReferenceDocument) => {
    // Open the tab first, inside the click, so the browser doesn't block it.
    const tab = window.open("", "_blank");
    try {
      const url = await documentUrl(doc);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (err) {
      tab?.close();
      fail(err);
    }
  };

  const remove = async (doc: ReferenceDocument) => {
    try {
      await removeDocument(doc);
      setDocs((list) => (list ?? []).filter((d) => d.id !== doc.id));
      setMessage(`Removed “${doc.title}”.`);
    } catch (err) {
      fail(err);
    }
    setConfirming(null);
  };

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">Kept beside the journal</div>
          <h1>Documents</h1>
          <p className="ask">What do I need close by?</p>
        </div>
        <button className="btn small" onClick={onBack}>
          <ChevronLeft size={18} aria-hidden="true" /> Back
        </button>
      </header>
      <p className="muted">
        Documents you want at hand while you work, such as the current case document. They are stored privately in your account. Add the new one each year;
        earlier ones stay until you remove them.
      </p>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      {message && (
        <p className="banner" role="status">
          {message}
        </p>
      )}

      <section aria-labelledby="docs-h">
        <h2 id="docs-h">Documents</h2>
        {docs === null ? (
          <p className="muted">Loading…</p>
        ) : docs.length === 0 ? (
          <p className="empty">No documents yet.</p>
        ) : (
          <ul className="list card">
            {docs.map((doc, i) => (
              <li key={doc.id} className="row">
                <button className="row-main" onClick={() => void open(doc)} aria-label={`Open ${doc.title}`}>
                  <FileText size={22} aria-hidden="true" className="doc-icon" />
                  <span className="row-text">
                    <span className="row-title">
                      {doc.title} {i === 0 && docs.length > 1 && <span className="pill accent">Newest</span>}
                    </span>
                    <span className="row-meta">
                      {[doc.period, `added ${fmtShortDate(isoToLocalDate(doc.created_at))}`, doc.file_name, fmtBytes(doc.size_bytes)].filter(Boolean).join(" · ")}
                    </span>
                    {doc.note && <span className="row-meta">{doc.note}</span>}
                  </span>
                  <ExternalLink size={18} aria-hidden="true" />
                </button>
                {confirming === doc.id ? (
                  <button className="btn small danger" onClick={() => void remove(doc)}>
                    Confirm
                  </button>
                ) : (
                  <button className="icon-btn" aria-label={`Remove ${doc.title}`} onClick={() => setConfirming(doc.id)}>
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="add-doc-h">
        <h2 id="add-doc-h">Add a document</h2>
        <form className="card log-form" onSubmit={(e) => void add(e)}>
          <label className="field">
            <span>File (PDF, Word or text, up to 25 MB)</span>
            <input key={fileKey} type="file" accept={DOCUMENT_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <div className="field-row">
            <label className="field grow">
              <span>Title</span>
              <input type="text" value={title} maxLength={120} placeholder="The Case for the President's Circle" onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="field half">
              <span>Year or period</span>
              <input type="text" value={period} maxLength={40} placeholder="FY26-27" onChange={(e) => setPeriod(e.target.value)} />
            </label>
          </div>
          <label className="field">
            <span>Note (optional)</span>
            <input type="text" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? "Uploading…" : "Add the document"}
          </button>
        </form>
      </section>
    </div>
  );
}
