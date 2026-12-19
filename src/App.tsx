// Path: src/App.tsx   Change type: NEW
import { Session } from "@supabase/supabase-js";
import { CalendarDays, Settings as SettingsIcon, X } from "lucide-react";
import { useEffect, useState } from "react";
import EntrySheet, { SheetTarget } from "./components/EntrySheet";
import { LedgerProvider, useLedger } from "./lib/store";
import { isConfigured, supabase } from "./lib/supabase";
import LoginView from "./views/LoginView";
import SettingsView from "./views/SettingsView";
import TodayView from "./views/TodayView";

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
  const [view, setView] = useState<"today" | "settings">("today");
  const [sheet, setSheet] = useState<SheetTarget | null>(null);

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
        {view === "today" ? <TodayView onOpen={setSheet} /> : <SettingsView email={email} />}
      </div>

      <nav className="bottom-nav" aria-label="Main">
        <button className={view === "today" ? "nav-btn on" : "nav-btn"} onClick={() => setView("today")}>
          <CalendarDays size={22} aria-hidden="true" />
          Today
        </button>
        <button className={view === "settings" ? "nav-btn on" : "nav-btn"} onClick={() => setView("settings")}>
          <SettingsIcon size={22} aria-hidden="true" />
          Settings
        </button>
      </nav>

      {sheet && <EntrySheet target={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}
