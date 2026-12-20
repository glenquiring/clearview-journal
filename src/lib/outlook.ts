// Path: src/lib/outlook.ts   Change type: NEW
// Hand-off to Outlook without any Microsoft 365 connection: a calendar file,
// a prefilled Outlook-on-the-web link, or plain text for the clipboard.

import { addDays, fmtClock, fmtLongDate, isoToLocalDate, parseLocalDate } from "./dates";
import { Commitment, TimeBlock } from "./types";

export interface OutlookEvent {
  id: string;
  title: string;
  allDay: boolean;
  /** Timed events: the planned block. All-day events: local midnight of the day. */
  start: Date;
  end: Date;
  /** All-day events only: the local date, YYYY-MM-DD. */
  day: string | null;
  location: string;
  body: string;
}

/** The event a commitment would become in Outlook, or null if it has no date yet. */
export function toOutlookEvent(c: Commitment, planned: TimeBlock | undefined): OutlookEvent | null {
  const body = [c.person ? `With: ${c.person}` : "", c.notes ?? ""].filter(Boolean).join("\n\n");
  const base = { id: c.id, title: c.title, location: c.location ?? "", body };
  if (planned && planned.ends_at) {
    return { ...base, allDay: false, start: new Date(planned.starts_at), end: new Date(planned.ends_at), day: null };
  }
  if (c.due_date) {
    return {
      ...base,
      allDay: true,
      start: parseLocalDate(c.due_date),
      end: parseLocalDate(addDays(c.due_date, 1)),
      day: c.due_date,
    };
  }
  return null;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** UTC timestamp in iCalendar form: 20261218T170000Z. */
const icsUtc = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const icsDate = (day: string) => day.replace(/-/g, "");
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Folds a content line at 75 octets, as the iCalendar standard requires. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > (parts.length === 0 ? 75 : 74)) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/** A one-event .ics file. */
export function toIcs(e: OutlookEvent, stamp: Date = new Date()): string {
  return toIcsMany([e], stamp);
}

/**
 * One .ics file holding many events. Each keeps a fixed UID, so a calendar
 * that honors UIDs updates an event it already has instead of adding a copy.
 */
export function toIcsMany(events: OutlookEvent[], stamp: Date = new Date()): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ClearView Journal//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", ...events.flatMap((e) => eventLines(e, stamp)), "END:VCALENDAR"];
  return lines.map(fold).join("\r\n") + "\r\n";
}

function eventLines(e: OutlookEvent, stamp: Date): string[] {
  return [
    "BEGIN:VEVENT",
    `UID:${e.id}@clearview-journal`,
    `DTSTAMP:${icsUtc(stamp)}`,
    e.allDay && e.day ? `DTSTART;VALUE=DATE:${icsDate(e.day)}` : `DTSTART:${icsUtc(e.start)}`,
    e.allDay && e.day ? `DTEND;VALUE=DATE:${icsDate(addDays(e.day, 1))}` : `DTEND:${icsUtc(e.end)}`,
    `SUMMARY:${icsText(e.title)}`,
    e.location ? `LOCATION:${icsText(e.location)}` : "",
    e.body ? `DESCRIPTION:${icsText(e.body)}` : "",
    "END:VEVENT",
  ].filter(Boolean);
}

/** Saves text as a calendar file through the browser's download. */
export function downloadIcs(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** A link that opens a new, prefilled event in Outlook on the web. The person still presses Save there. */
export function toOutlookWebUrl(e: OutlookEvent): string {
  const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: e.title,
    startdt: e.allDay && e.day ? e.day : iso(e.start),
    enddt: e.allDay && e.day ? addDays(e.day, 1) : iso(e.end),
    allday: String(e.allDay),
  });
  if (e.location) params.set("location", e.location);
  if (e.body) params.set("body", e.body);
  return `https://outlook.office.com/calendar/0/deeplink/compose?${params.toString()}`;
}

/** Plain text for pasting into Outlook or anywhere else. */
export function toPlainText(e: OutlookEvent): string {
  const when = e.allDay
    ? `${fmtLongDate(e.day ?? isoToLocalDate(e.start.toISOString()))} (all day)`
    : `${fmtLongDate(isoToLocalDate(e.start.toISOString()))}, ${fmtClock(e.start.toISOString())} to ${fmtClock(e.end.toISOString())}`;
  return [e.title, when, e.location ? `Location: ${e.location}` : "", e.body].filter(Boolean).join("\n");
}

/** A safe file name for the .ics download. */
export function icsFileName(e: OutlookEvent): string {
  const slug = e.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `${slug || "event"}.ics`;
}
