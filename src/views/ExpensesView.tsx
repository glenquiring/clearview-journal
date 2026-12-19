// Path: src/views/ExpensesView.tsx   Change type: NEW
// The expense journal. Every total on this screen is added up from the lines below it.

import { Camera, ChevronLeft, ChevronRight, Download, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { ExpenseTarget } from "../components/ExpenseSheet";
import { fmtMonthYear, fmtShortDate, localDateStr, monthKey } from "../lib/dates";
import { fmtMoney, fmtRate, inMonth, outstanding, statusLabel, sumCents, toCsv, totalsBy } from "../lib/expenses";
import { useLedger } from "../lib/store";
import { ExpenseLine, ExpenseStatus } from "../lib/types";

type Filter = "all" | ExpenseStatus | "org_card";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "to_submit", label: "To submit" },
  { id: "submitted", label: "Submitted" },
  { id: "reimbursed", label: "Reimbursed" },
  { id: "org_card", label: "Organization card" },
];
const NEXT_STATUS: Partial<Record<Filter, { status: ExpenseStatus; verb: string }>> = {
  to_submit: { status: "submitted", verb: "submitted" },
  submitted: { status: "reimbursed", verb: "reimbursed" },
};

const matches = (line: ExpenseLine, filter: Filter) =>
  filter === "all" || (filter === "org_card" ? line.status === null : line.status === filter);

export default function ExpensesView({ onOpen }: { onOpen: (target: ExpenseTarget) => void }) {
  const ledger = useLedger();
  const { expenses, categories, areas, commitments, photos } = ledger;
  const today = localDateStr();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)) - 1);
  const [filter, setFilter] = useState<Filter>("all");
  const [allDates, setAllDates] = useState(false);

  const names = useMemo(() => {
    const category = new Map(categories.map((c) => [c.id, c.name]));
    const area = new Map(areas.map((a) => [a.id, a.name]));
    const commitment = new Map(commitments.map((c) => [c.id, c.title]));
    return {
      category: (l: ExpenseLine) => (l.category_id && category.get(l.category_id)) || "",
      area: (l: ExpenseLine) => (l.area_id && area.get(l.area_id)) || "",
      commitment: (l: ExpenseLine) => (l.commitment_id && commitment.get(l.commitment_id)) || "",
    };
  }, [categories, areas, commitments]);

  const key = monthKey(year, month);
  const monthLabel = fmtMonthYear(year, month);
  const scope = allDates
    ? [...expenses].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || a.payee.localeCompare(b.payee))
    : inMonth(expenses, key);
  const shown = scope.filter((l) => matches(l, filter));
  const owed = outstanding(expenses);
  const byCategory = totalsBy(shown, (l) => names.category(l) || "No category");
  const photoCount = (id: string) => photos.filter((p) => p.expense_id === id).length;
  const next = NEXT_STATUS[filter];

  const shift = (by: number) => {
    const index = year * 12 + month + by;
    setYear(Math.floor(index / 12));
    setMonth(index % 12);
  };

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([toCsv(shown, names)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `expenses-${allDates ? "all" : key}${filter === "all" ? "" : `-${filter.replace("_", "-")}`}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="today">
      <header className="day-head">
        <div>
          <div className="eyebrow">{allDates ? "All dates" : monthLabel}</div>
          <h1>Expenses</h1>
        </div>
        {!allDates && (
          <div className="day-nav">
            <button className="icon-btn" aria-label="Previous month" onClick={() => shift(-1)}>
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <button className="icon-btn" aria-label="Next month" onClick={() => shift(1)}>
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          </div>
        )}
      </header>

      <div className="stat-row">
        <div className="stat">
          <span className="row-meta">To submit</span>
          <strong>{fmtMoney(owed.toSubmit)}</strong>
        </div>
        <div className="stat">
          <span className="row-meta">Awaiting payment</span>
          <strong>{fmtMoney(owed.awaiting)}</strong>
        </div>
        <div className="stat">
          <span className="row-meta">{allDates ? "Shown" : "This month"}</span>
          <strong>{fmtMoney(sumCents(shown))}</strong>
        </div>
      </div>

      <div className="sheet-actions">
        <button className="btn primary grow" onClick={() => onOpen({ mode: "new" })}>
          <Plus size={18} aria-hidden="true" /> Expense
        </button>
        <button className="btn grow" onClick={() => onOpen({ mode: "new", mileage: true })}>
          <Plus size={18} aria-hidden="true" /> Mileage
        </button>
      </div>

      <div className="chips" role="group" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.id} className={filter === f.id ? "chip on" : "chip plain"} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
        <button className={allDates ? "chip on" : "chip plain"} aria-pressed={allDates} onClick={() => setAllDates(!allDates)}>
          All dates
        </button>
      </div>

      {shown.length === 0 ? (
        <p className="empty">No expenses here yet.</p>
      ) : (
        <ul className="list">
          {shown.map((l) => {
            const count = photoCount(l.id);
            const meta = [
              names.area(l),
              names.commitment(l),
              l.miles !== null && l.rate_per_mile !== null ? `${l.miles} mi at $${fmtRate(l.rate_per_mile)}` : "",
              l.note ?? "",
            ].filter(Boolean);
            return (
              <li key={l.id} className="row">
                <button className="row-main" onClick={() => onOpen({ mode: "edit", id: l.id })}>
                  <span className="row-text">
                    <span className="eyebrow sub">
                      {fmtShortDate(l.spent_on)}
                      {names.category(l) ? ` · ${names.category(l)}` : ""}
                    </span>
                    <span className="row-title">{l.payee}</span>
                    <span className="row-meta">
                      {meta.join(" · ")}
                      {count > 0 && (
                        <span className="photo-count">
                          <Camera size={13} aria-hidden="true" /> {count} photo{count === 1 ? "" : "s"}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="amount">
                    <strong>{fmtMoney(l.total_cents)}</strong>
                    <span className={l.status === "to_submit" ? "pill warn" : l.status === "reimbursed" ? "pill done" : "pill"}>
                      {statusLabel(l)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {shown.length > 0 && (
        <div className="sheet-actions">
          {next && (
            <button className="btn grow" onClick={() => void ledger.setExpenseStatus(shown.map((l) => l.id), next.status)}>
              Mark {shown.length === 1 ? "this one" : `these ${shown.length}`} as {next.verb}
            </button>
          )}
          <button className="btn grow" onClick={exportCsv}>
            <Download size={16} aria-hidden="true" /> Export {shown.length} as CSV
          </button>
        </div>
      )}

      {byCategory.length > 1 && (
        <section aria-label="By category">
          <h2>By category</h2>
          <ul className="list">
            {byCategory.map((g) => (
              <li key={g.label} className="row totals-row">
                <span className="row-title regular">{g.label}</span>
                <span className="row-meta count">{g.count}</span>
                <strong>{fmtMoney(g.cents)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="muted small">Every total here is added up from the lines above. Organization-card lines are never counted as owed to you.</p>
    </div>
  );
}
