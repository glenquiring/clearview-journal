// Path: src/lib/expenses.ts   Change type: NEW
// Pure money math for the expense journal. Every figure shown is added up
// from expense lines here; nothing is stored as a total. Money is whole cents.

import { ExpenseLine, ExpenseStatus, PAID_WITH_LABELS, STATUS_LABELS } from "./types";

/** "$1,234.50" from cents. */
export function fmtMoney(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** Cents as a plain decimal for forms and CSV: "1234.50". */
export function centsToDecimal(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** A rate per mile with at least two decimals and no padding beyond that: "0.70", "0.725". */
export function fmtRate(rate: number): string {
  const trimmed = rate.toFixed(4).replace(/0+$/, "");
  const decimals = trimmed.split(".")[1]?.length ?? 0;
  return decimals >= 2 ? trimmed : rate.toFixed(2);
}

/** Cents from typed text such as "42", "42.5", "$1,234.50". Null if it is not a positive amount. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [dollars, fraction = ""] = clean.split(".");
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, "0"));
  return cents > 0 && Number.isSafeInteger(cents) ? cents : null;
}

/** A positive number with at most `decimals` places, from typed text; else null. */
export function parsePositive(text: string, decimals: number): number | null {
  const clean = text.replace(/[$,\s]/g, "");
  if (!new RegExp(`^\\d*(\\.\\d{1,${decimals}})?$`).test(clean) || clean === "" || clean === ".") return null;
  const value = Number(clean);
  return value > 0 ? value : null;
}

/**
 * Cents for a mileage line, in whole-number arithmetic so it matches the
 * database's own total exactly: miles to one decimal, rate to four.
 */
export function mileageCents(miles: number, ratePerMile: number): number {
  const tenths = Math.round(miles * 10);
  const tenThousandths = Math.round(ratePerMile * 10_000);
  return Math.round((tenths * tenThousandths) / 1000);
}

export function sumCents(lines: ExpenseLine[]): number {
  return lines.reduce((total, line) => total + line.total_cents, 0);
}

export const withStatus = (lines: ExpenseLine[], status: ExpenseStatus | null) => lines.filter((l) => l.status === status);

/** Money still owed to the user, across all dates. */
export function outstanding(lines: ExpenseLine[]): { toSubmit: number; awaiting: number } {
  return { toSubmit: sumCents(withStatus(lines, "to_submit")), awaiting: sumCents(withStatus(lines, "submitted")) };
}

/** Lines dated in a month, given as "YYYY-MM", newest first. */
export function inMonth(lines: ExpenseLine[], month: string): ExpenseLine[] {
  return lines
    .filter((l) => l.spent_on.startsWith(month))
    .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || a.payee.localeCompare(b.payee));
}

/** Totals grouped by any label, largest first. */
export function totalsBy(lines: ExpenseLine[], label: (line: ExpenseLine) => string): { label: string; cents: number; count: number }[] {
  const groups = new Map<string, { cents: number; count: number }>();
  for (const line of lines) {
    const key = label(line);
    const group = groups.get(key) ?? { cents: 0, count: 0 };
    group.cents += line.total_cents;
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups].map(([name, g]) => ({ label: name, ...g })).sort((a, b) => b.cents - a.cents || a.label.localeCompare(b.label));
}

/** "To submit", "Submitted", "Reimbursed", or "Organization card" for lines with no reimbursement. */
export function statusLabel(line: ExpenseLine): string {
  return line.status ? STATUS_LABELS[line.status] : PAID_WITH_LABELS.org_card;
}

export interface CsvLookups {
  category: (line: ExpenseLine) => string;
  area: (line: ExpenseLine) => string;
  commitment: (line: ExpenseLine) => string;
}

export const CSV_HEADER = [
  "Date", "Payee", "Category", "Area", "Amount", "Paid with", "Status", "Miles", "Rate per mile", "Linked entry", "Note",
];

/** One CSV cell: quoted when needed, and never able to run as a spreadsheet formula. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** The lines as CSV text, oldest first, one row per line. Amounts are plain decimals. */
export function toCsv(lines: ExpenseLine[], lookups: CsvLookups): string {
  const rows = [...lines]
    .sort((a, b) => a.spent_on.localeCompare(b.spent_on) || a.payee.localeCompare(b.payee))
    .map((l) =>
      [
        l.spent_on,
        cell(l.payee),
        cell(lookups.category(l)),
        cell(lookups.area(l)),
        centsToDecimal(l.total_cents),
        PAID_WITH_LABELS[l.paid_with],
        l.status ? STATUS_LABELS[l.status] : "",
        l.miles === null ? "" : String(l.miles),
        l.rate_per_mile === null ? "" : String(l.rate_per_mile),
        cell(lookups.commitment(l)),
        cell(l.note ?? ""),
      ].join(","),
    );
  return [CSV_HEADER.join(","), ...rows].join("\r\n") + "\r\n";
}
