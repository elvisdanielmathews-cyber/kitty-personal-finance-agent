import { useState } from "react";
import { useFinance } from "../store.jsx";
import { hasSupabase, config } from "../config.js";
import { notificationsOn, enableNotifications, disableNotifications, downloadCalendar } from "../reminders.js";
import { linkBank, syncBanks } from "../plaid.js";
import { money0 } from "../util.js";
import { Panel } from "./parts.jsx";
import EmailImport from "./EmailImport.jsx";

export default function Settings({ user, onLeave }) {
  const fin = useFinance();
  return (
    <div className="stack">
      <h1 className="page-title">Settings</h1>
      <div className="grid2" style={{ alignItems: "start" }}>
        <EmailImport />
        <div className="stack">
          <Reminders />
          <Budgets />
          {fin.mode === "account" && <Banks />}
          <Panel title="Account">
            {fin.mode === "account" ? (
              <p className="small muted" style={{ marginTop: 0 }}>Signed in as {user?.email}. Only you can see your data.</p>
            ) : (
              <p className="small muted" style={{ marginTop: 0 }}>You're using sample data saved in this browser.{hasSupabase ? " Create an account to keep your own bills." : ""}</p>
            )}
            <div className="row" style={{ flexWrap: "wrap" }}>
              {fin.mode === "sample" && <button className="btn" onClick={fin.resetSample}>Reset sample data</button>}
              <button className="btn" onClick={onLeave}>{fin.mode === "account" ? "Sign out" : hasSupabase ? "Sign in or create account" : "Back to welcome screen"}</button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Reminders() {
  const fin = useFinance();
  const [on, setOn] = useState(notificationsOn);
  const [err, setErr] = useState(null);
  return (
    <Panel title="Reminders">
      <label className="row small" style={{ gap: 8, marginBottom: 10 }}>Remind me
        <select className="input" style={{ width: "auto", padding: "6px 8px" }} value={fin.data.reminderDays} onChange={(e) => fin.setReminderDays(+e.target.value)}>
          {[1, 2, 3, 5, 7].map((d) => <option key={d} value={d}>{d} day{d > 1 ? "s" : ""}</option>)}
        </select>
        before a bill is due
      </label>
      <div className="stack" style={{ gap: 8 }}>
        <button className="btn block" disabled={config.demoOnly} onClick={() => downloadCalendar(fin)}>Add bills to my calendar{config.demoOnly ? " (on the full site)" : ""}</button>
        <p className="tiny muted" style={{ margin: 0 }}>Downloads a calendar file with an alert for each bill. Open it on your phone or computer and your calendar app reminds you, even when Kitty is closed. Download it again after adding bills.</p>
        <label className="check small">
          <input type="checkbox" checked={on} onChange={async (e) => {
            setErr(null);
            try { if (e.target.checked) await enableNotifications(); else disableNotifications(); setOn(e.target.checked); }
            catch (x) { setErr(x.message); }
          }} />
          Also show browser notifications when I open Kitty
        </label>
        {err && <div className="notice error small">{err}</div>}
      </div>
    </Panel>
  );
}

function Budgets() {
  const fin = useFinance();
  const [name, setName] = useState("");
  const [limit, setLimit] = useState("");
  return (
    <Panel title="Monthly budgets">
      <div className="list">
        {fin.data.spending.map((s) => (
          <div className="item" key={s.name} style={{ padding: "6px 0" }}>
            <span className="grow small">{s.name}</span>
            <input className="input num" style={{ width: 110, padding: "5px 8px" }} type="number" min="0" step="10" aria-label={`${s.name} budget`}
              defaultValue={s.budget} onBlur={(e) => { const v = Number(e.target.value); if (v !== s.budget && v >= 0) fin.setBudget(s.name, v); }} />
          </div>
        ))}
      </div>
      <form className="row" style={{ marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); if (name.trim() && +limit >= 0) { fin.setBudget(name.trim(), +limit); setName(""); setLimit(""); } }}>
        <input className="input" placeholder="New category" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="input" style={{ width: 110 }} type="number" min="0" placeholder="$ / month" value={limit} onChange={(e) => setLimit(e.target.value)} />
        <button className="btn sm" disabled={!name.trim() || limit === ""}>Add</button>
      </form>
      <p className="tiny muted" style={{ marginBottom: 0 }}>Total {money0(fin.totalBudget)} a month.</p>
    </Panel>
  );
}

function Banks() {
  const fin = useFinance();
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn) => {
    setBusy(true); setMsg(null);
    try { const r = await fn(); await fin.reload(); setMsg(r); } catch (e) { setMsg(e.message || String(e)); }
    setBusy(false);
  };
  return (
    <Panel title="Banks and cards">
      <p className="small muted" style={{ marginTop: 0 }}>Link a bank through Plaid to bring in card balances, spending and loan due dates. Kitty can't move money.</p>
      <div className="row">
        <button className="btn" disabled={busy} onClick={() => run(async () => { const n = await linkBank(); return n ? `Linked ${n}.` : null; })}>Link a bank</button>
        <button className="btn" disabled={busy} onClick={() => run(async () => { await syncBanks(); return "Up to date."; })}>Refresh</button>
      </div>
      {msg && <p className="small muted">{msg}</p>}
    </Panel>
  );
}
