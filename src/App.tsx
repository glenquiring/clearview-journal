// Path: src/App.tsx   Change type: REPLACEMENT (Phase 3: Expenses screen and expense sheet)
import { Session } from "@supabase/supabase-js";
import { CalendarDays, CalendarRange, CheckSquare, Flag, Search, Wallet, X } from "lucide-react";
import { useEffect, useState } from "react";
import EntrySheet, { SheetTarget } from "./components/EntrySheet";
import ExpenseSheet, { ExpenseTarget } from "./components/ExpenseSheet";
import { localDateStr } from "./lib/dates";
import { LedgerProvider, useLedger } from "./lib/store";
import { isConfigured, supabase } from "./lib/supabase";
import LoginView from "./views/LoginView";
import ExpensesView from "./views/ExpensesView";
import SearchView from "./views/SearchView";
import SettingsView from "./views/SettingsView";
import TasksView from "./views/TasksView";
import TodayView from "./views/TodayView";
import WeekView from "./views/WeekView";
import YearView from "./views/YearView";

type View = "today" | "week" | "year" | "tasks" | "expenses" | "search" | "settings";
const NAV = [
  { view: "today", label: "Today", Icon: CalendarDays },
  { view: "week", label: "Week", Icon: CalendarRange },
  { view: "year", label: "Year", Icon: Flag },
  { view: "tasks", label: "Tasks", Icon: CheckSquare },
  { view: "expenses", label: "Expenses", Icon: Wallet },
  { view: "search", label: "Search", Icon: Search },
] as const;

export default function App() {
  // undefined = still checking; null = signed out.
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    if (!isConfigured) return;
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!isConfigured) {
    return (
      <main className="center-page">
        <h1>ClearView Journal</h1>
        <p className="muted">
          This copy is not connected to its database yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see
          .env.example), then rebuild.
        </p>
      </main>
    );
  }
  if (session === undefined) return <main className="center-page muted">Loading…</main>;
  if (!session) return <LoginView />;
  return (
    <LedgerProvider key={session.user.id}>
      <Shell email={session.user.email ?? ""} />
    </LedgerProvider>
  );
}

function Shell({ email }: { email: string }) {
  const ledger = useLedger();
  const [view, setView] = useState<View>("today");
  // The day in focus, shared by Today and Week.
  const [day, setDay] = useState(() => localDateStr());
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [expenseSheet, setExpenseSheet] = useState<ExpenseTarget | null>(null);

  if (ledger.loading) return <main className="center-page muted">Loading your journal…</main>;

  return (
    <div className="app">
      {ledger.offline && (
        <div className="banner" role="status">
          Can't reach the server. Showing the last copy saved on this device; changes won't save.
          <button className="link" onClick={() => void ledger.reload()}>
            Try again
          </button>
        </div>
      )}
      {ledger.error && (
        <div className="banner banner-warn" role="alert">
          <span>{ledger.error}</span>
          <button className="icon-btn" aria-label="Dismiss message" onClick={ledger.clearError}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="screen">
        {view === "today" && <TodayView day={day} setDay={setDay} onOpen={setSheet} onSettings={() => setView("settings")} />}
        {view === "week" && (
          <WeekView
            day={day}
            setDay={setDay}
            onOpen={setSheet}
            onPickDay={(d) => {
              setDay(d);
              setView("today");
            }}
          />
        )}
        {view === "year" && <YearView onOpen={setSheet} />}
        {view === "tasks" && <TasksView onOpen={setSheet} />}
        {view === "expenses" && <ExpensesView onOpen={setExpenseSheet} />}
        {view === "search" && <SearchView onOpen={setSheet} />}
        {view === "settings" && <SettingsView email={email} onBack={() => setView("today")} />}
      </div>

      <nav className="bottom-nav" aria-label="Main">
        {NAV.map(({ view: target, label, Icon }) => (
          <button
            key={target}
            className={view === target ? "nav-btn on" : "nav-btn"}
            aria-current={view === target ? "page" : undefined}
            onClick={() => {
              if (target === "today" && view === "today") setDay(localDateStr());
              setView(target);
            }}
          >
            <Icon size={22} aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>

      {sheet && (
        <EntrySheet
          target={sheet}
          onClose={() => setSheet(null)}
          onExpense={(target) => {
            setSheet(null);
            setExpenseSheet(target);
          }}
        />
      )}
      {expenseSheet && <ExpenseSheet target={expenseSheet} onClose={() => setExpenseSheet(null)} />}
    </div>
  );
}
