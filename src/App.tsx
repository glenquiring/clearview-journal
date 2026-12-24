// Path: src/App.tsx   Change type: REPLACEMENT (Journal and Reference screens)
import { Session } from "@supabase/supabase-js";
import { BarChart3, BookOpen, CalendarDays, HeartPulse, NotebookPen, CircleHelp, CalendarRange, CheckSquare, FileInput, Flag, Menu, Mic, Search, Settings as SettingsIcon, Wallet, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import CommandBar from "./components/CommandBar";
import HelpPanel from "./components/HelpPanel";
import { backupFileName, downloadJson, exportBackup } from "./lib/backup";
import { Command, matchCommands } from "./lib/commands";
import { term } from "./lib/glossary";
import { HelpKey } from "./lib/help";
import { ScreenPart, Tip } from "./lib/tips";
import { runningBlock } from "./lib/ledger";
import { fmtShortDate } from "./lib/dates";
import EntrySheet, { SheetTarget } from "./components/EntrySheet";
import ExpenseSheet, { ExpenseTarget } from "./components/ExpenseSheet";
import { localDateStr } from "./lib/dates";
import { LedgerProvider, useLedger } from "./lib/store";
import { isConfigured, supabase } from "./lib/supabase";
import LoginView from "./views/LoginView";
import ConsentView from "./views/ConsentView";
import { isConsentPath } from "./lib/connections";
import CaptureView from "./views/CaptureView";
import ExpensesView from "./views/ExpensesView";
import ImportView from "./views/ImportView";
import JournalView from "./views/JournalView";
import MoreView from "./views/MoreView";
import HealthView from "./views/HealthView";
import ReferenceView from "./views/ReferenceView";
import ReportsView from "./views/ReportsView";
import SearchView from "./views/SearchView";
import SettingsView from "./views/SettingsView";
import TasksView from "./views/TasksView";
import TodayView from "./views/TodayView";
import WeekView from "./views/WeekView";
import YearView from "./views/YearView";

type View = "today" | "journal" | "health" | "reference" | "week" | "tasks" | "expenses" | "more" | "year" | "reports" | "search" | "capture" | "import" | "settings";
interface NavItem {
  view: View;
  label: string;
  /** For the phone's bottom bar, where a long name would not fit. */
  short?: string;
  Icon: typeof Menu;
}
// Wide screens: every screen is listed in the left sidebar, in two groups.
const SIDE_MAIN: NavItem[] = [
  { view: "today", label: "Today", Icon: CalendarDays },
  { view: "journal", label: "Time and contacts", short: "Time", Icon: NotebookPen },
  { view: "week", label: "Week", Icon: CalendarRange },
  { view: "tasks", label: "Tasks", Icon: CheckSquare },
  { view: "expenses", label: "Expenses", Icon: Wallet },
  { view: "reports", label: "Reports", Icon: BarChart3 },
  { view: "search", label: "Search", Icon: Search },
  { view: "capture", label: "Speak it in", Icon: Mic },
];
const SIDE_REST: NavItem[] = [
  { view: "year", label: "Year plan", Icon: Flag },
  { view: "import", label: "Outlook", Icon: FileInput },
  { view: "health", label: "Health", Icon: HeartPulse },
  { view: "reference", label: "Documents", Icon: BookOpen },
  { view: "settings", label: "Settings", Icon: SettingsIcon },
];
// Phones: the bottom bar holds six screens and More. Search, Speak it in and the rest are under More;
// Speak it in is also the microphone on Today.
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
  // An app such as Claude is asking to connect: show only the question, not the journal.
  if (isConsentPath(window.location.pathname)) return <ConsentView email={session.user.email ?? ""} />;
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
  // The tab a program tip asked for. A screen reads it as it opens; then it is cleared,
  // so the same screen opens in its usual way next time.
  const [part, setPart] = useState<ScreenPart | undefined>();
  useEffect(() => setPart(undefined), [view]);
  // The day in focus, shared by Today and Week.
  const [day, setDay] = useState(() => localDateStr());
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [expenseSheet, setExpenseSheet] = useState<ExpenseTarget | null>(null);


  const [helpOpen, setHelpOpen] = useState(false);
  const [asked, setAsked] = useState<{ topic: HelpKey; note?: string } | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [seed, setSeed] = useState<{ search: string; capture: string; n: number }>({ search: "", capture: "", n: 0 });
  const [notice, setNotice] = useState<string | null>(null);

  // Ctrl + K (Command + K on a Mac) opens the command bar from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setHelpOpen(false);
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const closeHelp = useCallback(() => {
    setHelpOpen(false);
    setAsked(null);
  }, []);
  const closeCommand = useCallback(() => setCommandOpen(false), []);

  // Every hook is above this line; an early return must not come before a hook.
  if (ledger.loading) return <main className="center-page muted">Loading your journal…</main>;

  const match = (text: string) =>
    matchCommands(text, {
      today: localDateStr(),
      timerRunning: runningBlock(ledger.blocks) !== undefined && runningBlock(ledger.blocks) !== null,
      openTasks: ledger.commitments.filter((c) => c.kind === "task" && !c.done).map((c) => ({ id: c.id, title: c.title })),
    });

  const runCommand = async (command: Command) => {
    const a = command.action;
    setCommandOpen(false);
    if (a.type !== "help") closeHelp();
    if (a.type === "go") setView(a.view);
    else if (a.type === "add_task") {
      const ok = await ledger.addCommitment({ kind: "task", title: a.title, area_id: ledger.defaultAreaId, due_date: a.dueDate });
      if (ok) setNotice(`Added task: ${a.title}${a.dueDate ? `, due ${fmtShortDate(a.dueDate)}` : ""}.`);
    } else if (a.type === "new_entry") setSheet({ mode: "new", kind: a.kind, title: a.title });
    else if (a.type === "new_expense") setExpenseSheet({ mode: "new", mileage: a.mileage });
    else if (a.type === "start_timer") {
      if (await ledger.startTimer(a.commitmentId)) setView("today");
    } else if (a.type === "stop_timer") {
      if (await ledger.stopTimer()) setNotice("Timer stopped. The time is recorded on its entry.");
    } else if (a.type === "search") {
      setSeed((s) => ({ ...s, search: a.text, n: s.n + 1 }));
      setView("search");
    } else if (a.type === "theme") void ledger.setTheme(a.theme);
    else if (a.type === "backup") {
      try {
        downloadJson(await exportBackup(), backupFileName());
        setNotice("Backup downloaded.");
      } catch {
        setNotice("The backup couldn't be made. Check the connection and try again.");
      }
    } else if (a.type === "print_report") {
      setView("reports");
      window.setTimeout(() => window.print(), 500);
    } else if (a.type === "help") {
      setAsked({ topic: a.topic, note: a.note });
      setHelpOpen(true);
    } else if (a.type === "claude") {
      setSeed((s) => ({ ...s, capture: a.text, n: s.n + 1 }));
      setView("capture");
    }
  };

  // "Learn more" on a program tip: the word's definition, or a help topic.
  const learn = ({ topic, word }: { topic: HelpKey; word?: string }) => {
    const found = word ? term(word) : undefined;
    setAsked({ topic, note: found ? `${found.word}: ${found.means} ${found.asks}` : undefined });
    setHelpOpen(true);
  };

  // "Take me there" on a program tip.
  const visit = (place: NonNullable<Tip["open"]>) => {
    setPart(place.part);
    setView(place.view);
  };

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
        <button className="side-btn side-cmd" onClick={() => setCommandOpen(true)}>
          <Search size={18} aria-hidden="true" />
          Commands
          <kbd>Ctrl K</kbd>
        </button>
      </nav>
      <div className="screen">
        {view === "today" && (
          <TodayView day={day} setDay={setDay} onOpen={setSheet} onSettings={() => setView("settings")} onSpeak={() => setView("capture")} onAllTasks={() => setView("tasks")} onLearn={learn} onVisit={visit} />
        )}
        {view === "week" && (
          <WeekView
            startOn={part === "upcoming" ? "upcoming" : "week"}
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
        {view === "journal" && <JournalView day={day} setDay={setDay} onOpen={setSheet} startOn={part === "upcoming" ? undefined : part} />}
        {view === "health" && <HealthView onBack={back} />}
        {view === "reference" && <ReferenceView onBack={back} />}
        {view === "more" && <MoreView onGo={setView} />}
        {view === "reports" && <ReportsView />}
        {view === "search" && <SearchView key={`search-${seed.n}`} onOpen={setSheet} initialText={seed.search} />}
        {view === "capture" && <CaptureView key={`capture-${seed.n}`} onBack={back} onEntry={setSheet} onExpense={setExpenseSheet} initialText={seed.capture} />}
        {view === "import" && <ImportView onBack={back} />}
        {view === "settings" && <SettingsView email={email} onBack={back} />}
      </div>
      </div>

      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      <button className="help-fab" aria-label="Help and commands" onClick={() => setHelpOpen(true)}>
        <CircleHelp size={26} aria-hidden="true" />
      </button>
      {helpOpen && <HelpPanel context={view} asked={asked} match={match} onRun={(c) => void runCommand(c)} onClose={closeHelp} />}
      {commandOpen && <CommandBar match={match} onRun={(c) => void runCommand(c)} onClose={closeCommand} />}

      <nav className="bottom-nav" aria-label="Main (phone)">
        {NAV.map(({ view: target, label, short, Icon }) => (
          <button
            key={target}
            className={inNav(view) === target ? "nav-btn on" : "nav-btn"}
            aria-current={inNav(view) === target ? "page" : undefined}
            onClick={() => go(target)}
          >
            <Icon size={20} aria-hidden="true" />
            {short ?? label}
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
