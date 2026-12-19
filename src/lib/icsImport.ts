// Path: src/lib/icsImport.ts   Change type: NEW
// Reads a calendar file (.ics) exported from Outlook into plain events for review before import.

import { addDays, combine, localDateStr } from "./dates";

export interface ImportedEvent {
  /** Stable identifier, so the same event is never imported twice. */
  uid: string;
  title: string;
  allDay: boolean;
  /** Timed events. */
  start: Date | null;
  end: Date | null;
  /** The local date the event falls on (its first day). */
  day: string;
  /** All-day events lasting more than one day: the last day. */
  lastDay: string | null;
  location: string;
  description: string;
  /** True when the file says the event repeats; only this first occurrence is read. */
  repeats: boolean;
}

/** Joins folded lines: a line starting with a space or tab continues the one before. */
function unfold(text: string): string[] {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

function unescapeText(value: string): string {
  return value.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1").trim();
}

interface Prop {
  params: Record<string, string>;
  value: string;
}

function parseLine(line: string): { name: string; prop: Prop } | null {
  // The value starts after the first colon that is not inside a quoted parameter.
  let inQuotes = false;
  let colon = -1;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === '"') inQuotes = !inQuotes;
    else if (line[i] === ":" && !inQuotes) {
      colon = i;
      break;
    }
  }
  if (colon < 1) return null;
  const [name, ...rawParams] = line.slice(0, colon).split(";");
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: name.toUpperCase(), prop: { params, value: line.slice(colon + 1) } };
}

/**
 * A date or date-time from the file. Times ending in Z are UTC. Any other time,
 * including one with a named time zone, is read as the clock time on this device;
 * that is right when the calendar and the device are in the same time zone.
 */
function parseWhen(prop: Prop): { allDay: boolean; day: string; at: Date | null } | null {
  const v = prop.value.trim();
  const date = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (date || prop.params.VALUE === "DATE") {
    const m = date ?? /^(\d{4})(\d{2})(\d{2})/.exec(v);
    return m ? { allDay: true, day: `${m[1]}-${m[2]}-${m[3]}`, at: null } : null;
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(v);
  if (!m) return null;
  if (m[7]) {
    const at = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)));
    return { allDay: false, day: localDateStr(at), at };
  }
  const day = `${m[1]}-${m[2]}-${m[3]}`;
  return { allDay: false, day, at: combine(day, `${m[4]}:${m[5]}`) };
}

/** Every usable event in the file, oldest first. Cancelled events and events with no start are left out. */
export function parseIcs(text: string): ImportedEvent[] {
  const events: ImportedEvent[] = [];
  let current: Record<string, Prop> | null = null;
  let depth = 0; // skips alarms and other parts nested inside an event

  for (const line of unfold(text)) {
    const parsed = parseLine(line);
    if (!parsed) continue;
    const { name, prop } = parsed;
    if (name === "BEGIN" && prop.value.toUpperCase() === "VEVENT") {
      current = {};
      depth = 0;
    } else if (name === "BEGIN" && current) {
      depth += 1;
    } else if (name === "END" && current && depth > 0) {
      depth -= 1;
    } else if (name === "END" && prop.value.toUpperCase() === "VEVENT" && current) {
      const event = toEvent(current);
      if (event) events.push(event);
      current = null;
    } else if (current && depth === 0 && !(name in current)) {
      current[name] = prop;
    }
  }
  return events.sort((a, b) => a.day.localeCompare(b.day) || (a.start?.getTime() ?? 0) - (b.start?.getTime() ?? 0));
}

function toEvent(props: Record<string, Prop>): ImportedEvent | null {
  if (props.STATUS?.value.toUpperCase() === "CANCELLED") return null;
  const start = props.DTSTART ? parseWhen(props.DTSTART) : null;
  if (!start) return null;
  const end = props.DTEND ? parseWhen(props.DTEND) : null;
  const title = unescapeText(props.SUMMARY?.value ?? "") || "(No title)";
  const base = props.UID?.value.trim() || `${title}|${props.DTSTART.value}`;
  // A changed occurrence of a repeating event shares the UID; its own date tells them apart.
  const uid = props["RECURRENCE-ID"] ? `${base}|${props["RECURRENCE-ID"].value}` : base;

  let lastDay: string | null = null;
  let endAt: Date | null = null;
  if (start.allDay) {
    // An all-day event's end date is the day after its last day.
    const last = end?.allDay ? addDays(end.day, -1) : start.day;
    lastDay = last > start.day ? last : null;
  } else {
    endAt = end?.at && start.at && end.at > start.at ? end.at : start.at ? new Date(start.at.getTime() + 30 * 60_000) : null;
  }

  return {
    uid: uid.slice(0, 500),
    title: title.slice(0, 200),
    allDay: start.allDay,
    start: start.at,
    end: endAt,
    day: start.day,
    lastDay,
    location: unescapeText(props.LOCATION?.value ?? ""),
    description: unescapeText(props.DESCRIPTION?.value ?? ""),
    repeats: Boolean(props.RRULE),
  };
}
