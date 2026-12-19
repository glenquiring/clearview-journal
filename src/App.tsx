// Path: src/App.tsx   Change type: REPLACEMENT (left sidebar on wide screens; Reports and Search in the phone bar)
import { Session } from "@supabase/supabase-js";
import { BarChart3, CalendarDays, CalendarRange, CheckSquare, FileInput, Flag, Menu, Mic, Search, Settings as SettingsIcon, Wallet, X } from "lucide-react";
import { useEffect, useState } from "react";
import EntrySheet, { SheetTarget } from "./components/EntrySheet";
import ExpenseSheet, { ExpenseTarget } from "./components/ExpenseSheet";
import { localDateStr } from "./lib/dates";
import { LedgerProvider, useLedger } from "./lib/store";
import { isConfigured, supabase } from "./lib/supabase";
import LoginView from "./views/LoginView";
import CaptureView from "./views/CaptureView";
import ExpensesView from "./views/ExpensesView";
import ImportView from "./views/ImportView";
import MoreView from "./views/MoreView";
import ReportsView from "./views/ReportsView";
import SearchView from "./views/SearchView";
import SettingsView from "./views/SettingsView";
import TasksView from "./views/TasksView";
import TodayView from "./views/TodayView";
import WeekView from "./views/WeekView";
import YearView from "./views/YearView";

type View = "today" | "week" | "tasks" | "expenses" | "more" | "year" | "reports" | "search" | "capture" | "import" | "settings";
interface NavItem {
  view: View;
  label: string;
  Icon: typeof Menu;
}
// Wide screens: every screen is listed in the left sidebar, in two groups.
const SIDE_MAIN: NavItem[] = [
  { view: "today", label: "Today", Icon: CalendarDays },
  { view: "week", label: "Week", Icon: CalendarRange },
  { view: "tasks", label: "Tasks", Icon: CheckSquare },
  { view: "expenses", label: "Expenses", Icon: Wallet },
  { view: "reports", label: "Reports", Icon: BarChart3 },
  { view: "search", label: "Search", Icon: Search },
  { view: "capture", label: "Speak it in", Icon: Mic },
];
const SIDE_REST: NavItem[] = [
  { view: "year", label: "Year plan", Icon: Flag },
  { view: "import", label: "Outlook import", Icon: FileInput },
  { view: "settings", label: "Settings", Icon: SettingsIcon },
];
// Phones: the bottom bar. Speak it in is the microphone on Today; the rest are under More.
const NAV: NavItem[] = [...SIDE_MAIN.slice(0, 6), { view: "more", label: "More", Icon: Menu }];
const isWide = () => window.matchMedia("(min-width: 900px)").matches;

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

/** The bottom-bar item a screen belongs under: screens reached from More light up More. */
function inNav(view: View): View {
  return NAV.some((item) => item.view === view) ? view : "more";
}

function Shell({ email }: { email: string }) {
  const ledger = useLedger();
  const [view, setView] = useState<View>("today");
  // The day in focus, shared by Today and Week.
  const [day, setDay] = useState(() => localDateStr());
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [expenseSheet, setExpenseSheet] = useState<ExpenseTarget | null>(null);

  if (ledger.loading) return <main className="center-page muted">Loading your journal…</main>;

  const go = (target: View) => {
    if (target === "today" && view === "today") setDay(localDateStr());
    setView(target);
  };
  // Back from a screen opened out of the More list; wide screens have no More list.
  const back = () => setView(isWide() ? "today" : "more");
  const sideButton = ({ view: target, label, Icon }: NavItem) => (
    <button key={target} className={view === target ? "side-btn on" : "side-btn"} aria-current={view === target ? "page" : undefined} onClick={() => go(target)}>
      <Icon size={18} aria-hidden="true" />
      {label}
    </button>
  );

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

      <div className="app-body">
      <nav className="side-nav" aria-label="Main">
        <div className="side-title">ClearView Journal</div>
        {SIDE_MAIN.map(sideButton)}
        <div className="side-sep" role="presentation" />
        {SIDE_REST.map(sideButton)}
      </nav>
      <div className="screen">
        {view === "today" && (
          <TodayView day={day} setDay={setDay} onOpen={setSheet} onSettings={() => setView("settings")} onSpeak={() => setView("capture")} />
        )}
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
        {view === "more" && <MoreView onGo={setView} />}
        {view === "reports" && <ReportsView />}
        {view === "search" && <SearchView onOpen={setSheet} />}
        {view === "capture" && <CaptureView onBack={back} onEntry={setSheet} onExpense={setExpenseSheet} />}
        {view === "import" && <ImportView onBack={back} />}
        {view === "settings" && <SettingsView email={email} onBack={back} />}
      </div>
      </div>

      <nav className="bottom-nav" aria-label="Main (phone)">
        {NAV.map(({ view: target, label, Icon }) => (
          <button
            key={target}
            className={inNav(view) === target ? "nav-btn on" : "nav-btn"}
            aria-current={inNav(view) === target ? "page" : undefined}
            onClick={() => go(target)}
          >
            <Icon size={20} aria-hidden="true" />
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
