import { useEffect, useState } from "react";
import { Home, ReceiptText, CalendarDays, CreditCard, ChartColumn, Settings } from "lucide-react";
import { supabase, openedFromPasswordReset } from "./supabase.js";
import { hasSupabase } from "./config.js";
import { FinanceProvider, useFinance } from "./store.jsx";
import Kitty from "./Kitty.jsx";
import Welcome, { NewPassword } from "./views/Welcome.jsx";
import HomeView from "./views/Home.jsx";
import BillsView from "./views/Bills.jsx";
import AppointmentsView from "./views/Appointments.jsx";
import CardsView from "./views/Cards.jsx";
import InsightsView from "./views/Insights.jsx";
import SettingsView from "./views/Settings.jsx";
import { useReminders } from "./reminders.js";

const TABS = [
  { id: "home", label: "Home", icon: Home, view: HomeView },
  { id: "bills", label: "Bills", icon: ReceiptText, view: BillsView },
  { id: "appointments", label: "Appointments", short: "Visits", icon: CalendarDays, view: AppointmentsView },
  { id: "cards", label: "Cards", icon: CreditCard, view: CardsView },
  { id: "insights", label: "Insights", icon: ChartColumn, view: InsightsView },
  { id: "settings", label: "Settings", icon: Settings, view: SettingsView },
];

function useRoute() {
  const read = () => (window.location.hash.replace(/^#\/?/, "").split("?")[0] || "home");
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export default function App() {
  // mode: null while checking, "welcome", "sample" or "account"
  const [mode, setMode] = useState(null);
  const [user, setUser] = useState(null);
  const [recovering, setRecovering] = useState(openedFromPasswordReset);

  useEffect(() => {
    if (!supabase) { setMode(localStorage.getItem("kitty.mode") === "sample" ? "sample" : "welcome"); return; }
    // The live site has real accounts only; sample data is for the demo build.
    localStorage.removeItem("kitty.mode");
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) { setUser(data.session.user); setMode("account"); }
      else setMode("welcome");
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      setUser(session?.user ?? null);
      if (session) setMode("account");
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (mode === null) return <div className="welcome"><Kitty size={110} /></div>;
  if (recovering && mode === "account") return <NewPassword onDone={() => { setRecovering(false); window.location.hash = "#/home"; }} />;
  if (mode === "welcome") return <Welcome onSample={() => { localStorage.setItem("kitty.mode", "sample"); setMode("sample"); }} />;

  const leave = async () => {
    localStorage.removeItem("kitty.mode");
    if (supabase && mode === "account") await supabase.auth.signOut();
    window.location.hash = "";
    setMode("welcome");
  };
  return (
    <FinanceProvider key={mode} mode={mode}>
      <Shell user={user} onLeave={leave} />
    </FinanceProvider>
  );
}

function Shell({ user, onLeave }) {
  const route = useRoute();
  const fin = useFinance();
  useReminders(fin);
  const tab = TABS.find((t) => t.id === route) ?? TABS[0];
  const View = tab.view;
  return (
    <div className="shell">
      {fin.mode === "sample" && (
        <div className="banner">
          You're looking at sample data. {hasSupabase ? <a href="#" onClick={(e) => { e.preventDefault(); onLeave(); }}>Create your account</a> : "Accounts switch on once the site is connected to its database."}
        </div>
      )}
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#/home"><Kitty size={32} coins={false} label="Kitty" />Kitty</a>
          <nav className="tabs" aria-label="Sections">
            {TABS.map((t) => (
              <a key={t.id} className="tab" href={`#/${t.id}`} aria-current={t.id === tab.id ? "page" : undefined}>
                <t.icon size={20} aria-hidden="true" />
                <span>{t.short && window.matchMedia?.("(max-width: 760px)").matches ? t.short : t.label}</span>
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main>
        {fin.error && (
          <div className="notice error" role="alert" style={{ marginBottom: 14 }}>
            {fin.error} <button className="linkbtn" onClick={fin.clearError}>Dismiss</button>
          </div>
        )}
        {fin.data ? <View user={user} onLeave={onLeave} /> : !fin.error && <div className="hero"><Kitty size={110} /><p className="muted">Loading…</p></div>}
      </main>
    </div>
  );
}
