// Path: src/lib/documents.ts   Change type: NEW
// Reference documents: files kept for reference, such as the current case
// document. Rows are in `documents`; the files are in a private bucket that
// only their owner can read.

import { supabase } from "./supabase";
import { ReferenceDocument } from "./types";

const BUCKET = "documents";
const COLS = "id,title,period,note,storage_path,file_name,mime_type,size_bytes,created_at";
export const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  md: "text/markdown",
};
export const DOCUMENT_ACCEPT = ".pdf,.doc,.docx,.txt,.md";

/** Why a file can't be kept, or null when it can. */
export function documentProblem(file: { name: string; size: number }): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!TYPES[ext]) return "Choose a PDF, a Word document, or a plain text file.";
  if (file.size === 0) return "That file is empty.";
  if (file.size > MAX_DOCUMENT_BYTES) return "That file is over 25 MB.";
  return null;
}

export function fmtBytes(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function listDocuments(): Promise<ReferenceDocument[]> {
  const { data, error } = await supabase.from("documents").select(COLS).order("created_at", { ascending: false });
  if (error) throw new Error("The documents couldn't be loaded.");
  return (data ?? []) as ReferenceDocument[];
}

export async function addDocument(file: File, title: string, period: string, note: string): Promise<ReferenceDocument> {
  const problem = documentProblem(file);
  if (problem) throw new Error(problem);
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Sign in again to add a document.");
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const path = `${auth.user.id}/${crypto.randomUUID()}.${ext}`;
  // Sent as bytes with an explicit type, so the stored file never depends on what the browser guesses.
  const stored = await supabase.storage.from(BUCKET).upload(path, await file.arrayBuffer(), { contentType: TYPES[ext] });
  if (stored.error) throw new Error("The file couldn't be uploaded. Check the connection and try again.");
  const { data, error } = await supabase
    .from("documents")
    .insert({ title: title.trim(), period: period.trim() || null, note: note.trim() || null, storage_path: path, file_name: file.name, mime_type: TYPES[ext], size_bytes: file.size })
    .select(COLS)
    .single();
  if (error || !data) {
    await supabase.storage.from(BUCKET).remove([path]); // don't leave a file with no record
    throw new Error("The document couldn't be saved.");
  }
  return data as ReferenceDocument;
}

export async function removeDocument(doc: ReferenceDocument): Promise<void> {
  const removed = await supabase.storage.from(BUCKET).remove([doc.storage_path]);
  if (removed.error) throw new Error("The file couldn't be removed.");
  const { error } = await supabase.from("documents").delete().eq("id", doc.id);
  if (error) throw new Error("The document couldn't be removed.");
}

/** A private link to the file, good for one hour. */
export async function documentUrl(doc: ReferenceDocument): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(doc.storage_path, 3600);
  if (error || !data) throw new Error("The document couldn't be opened.");
  return data.signedUrl;
}
