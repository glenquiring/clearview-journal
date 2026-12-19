// Path: src/lib/expenses.test.ts   Change type: NEW
import { describe, expect, it } from "vitest";
import { centsToDecimal, fmtMoney, fmtRate, inMonth, mileageCents, outstanding, parseMoney, parsePositive, statusLabel, sumCents, toCsv, totalsBy } from "./expenses";
import { ExpenseLine } from "./types";

const line = (over: Partial<ExpenseLine>): ExpenseLine => ({
  id: "e1", spent_on: "2026-12-17", payee: "Coffee", category_id: null, area_id: null, commitment_id: null,
  paid_with: "own_card", amount_cents: 1140, miles: null, rate_per_mile: null, total_cents: 1140,
  status: "to_submit", submitted_on: null, reimbursed_on: null, note: null, ...over,
});

describe("money", () => {
  it("reads typed amounts into cents", () => {
    expect(parseMoney("42")).toBe(4200);
    expect(parseMoney("42.5")).toBe(4250);
    expect(parseMoney("$1,234.50")).toBe(123450);
    expect(parseMoney("0.07")).toBe(7);
    expect(parseMoney("19.99")).toBe(1999); // no floating-point drift
  });
  it("refuses what is not a positive amount", () => {
    for (const bad of ["", "0", "-5", "abc", "1.234", "1.2.3", "."]) expect(parseMoney(bad)).toBeNull();
  });
  it("reads miles and rates", () => {
    expect(parsePositive("24", 1)).toBe(24);
    expect(parsePositive("12.3", 1)).toBe(12.3);
    expect(parsePositive("12.34", 1)).toBeNull();
    expect(parsePositive(".725", 4)).toBe(0.725);
    expect(parsePositive("0", 1)).toBeNull();
  });
  it("formats", () => {
    expect(fmtMoney(123450)).toBe("$1,234.50");
    expect(centsToDecimal(1140)).toBe("11.40");
    expect([0.7, 0.725, 0.6555, 1].map(fmtRate)).toEqual(["0.70", "0.725", "0.6555", "1.00"]);
  });
  it("works out mileage the way the database does", () => {
    expect(mileageCents(24, 0.7)).toBe(1680);
    expect(mileageCents(12.3, 0.725)).toBe(892); // 8.9175 rounds up
    expect(mileageCents(0.1, 0.655)).toBe(7); // 0.0655 rounds up
    expect(mileageCents(33.3, 0.67)).toBe(2231);
  });
});

describe("totals come from the lines", () => {
  const lines = [
    line({ id: "1", total_cents: 1140, category_id: "meals" }),
    line({ id: "2", total_cents: 1680, amount_cents: null, miles: 24, rate_per_mile: 0.7, category_id: "mileage" }),
    line({ id: "3", total_cents: 3500, status: "submitted", spent_on: "2026-12-11", category_id: "meals" }),
    line({ id: "4", total_cents: 9900, status: "reimbursed", spent_on: "2026-11-30" }),
    line({ id: "5", total_cents: 5820, paid_with: "org_card", status: null, spent_on: "2026-12-15" }),
  ];
  it("adds up what is owed, leaving out organization-card and reimbursed lines", () => {
    expect(outstanding(lines)).toEqual({ toSubmit: 2820, awaiting: 3500 });
    expect(sumCents(lines)).toBe(22040);
  });
  it("lists a month newest first", () => {
    expect(inMonth(lines, "2026-12").map((l) => l.id)).toEqual(["1", "2", "5", "3"]);
    expect(inMonth(lines, "2026-11").map((l) => l.id)).toEqual(["4"]);
  });
  it("groups by category, largest first", () => {
    const groups = totalsBy(inMonth(lines, "2026-12"), (l) => l.category_id ?? "None");
    expect(groups).toEqual([
      { label: "None", cents: 5820, count: 1 },
      { label: "meals", cents: 4640, count: 2 },
      { label: "mileage", cents: 1680, count: 1 },
    ]);
  });
  it("labels organization-card lines", () => {
    expect(statusLabel(lines[4])).toBe("Organization card");
    expect(statusLabel(lines[0])).toBe("To submit");
  });
});

describe("CSV export", () => {
  const lookups = { category: () => "Meals", area: () => "Work", commitment: () => "" };
  it("writes one row per line, oldest first, with plain decimal amounts", () => {
    const csv = toCsv([line({ id: "b", spent_on: "2026-12-17" }), line({ id: "a", spent_on: "2026-12-09", payee: "Parking", total_cents: 3715 })], lookups);
    const rows = csv.split("\r\n");
    expect(rows[0]).toBe("Date,Payee,Category,Area,Amount,Paid with,Status,Miles,Rate per mile,Linked entry,Note");
    expect(rows[1]).toBe("2026-12-09,Parking,Meals,Work,37.15,My card,To submit,,,,");
    expect(rows[2]).toBe("2026-12-17,Coffee,Meals,Work,11.40,My card,To submit,,,,");
    expect(csv.endsWith("\r\n")).toBe(true);
  });
  it("includes miles and rate, and quotes commas, quotes and line breaks", () => {
    const csv = toCsv(
      [line({ payee: 'Cafe "Luna", Orcutt', note: "two\nlines", amount_cents: null, miles: 24, rate_per_mile: 0.7, total_cents: 1680, status: null, paid_with: "org_card" })],
      lookups,
    );
    expect(csv.split("\r\n")[1]).toBe('2026-12-17,"Cafe ""Luna"", Orcutt",Meals,Work,16.80,Organization card,,24,0.7,,"two\nlines"');
  });
  it("defuses cells that would run as formulas", () => {
    const csv = toCsv([line({ payee: "=SUM(A1:A9)", note: "+1 805 555 0100" })], lookups);
    expect(csv).toContain(",'=SUM(A1:A9),");
    expect(csv).toContain(",'+1 805 555 0100\r\n");
  });
});
