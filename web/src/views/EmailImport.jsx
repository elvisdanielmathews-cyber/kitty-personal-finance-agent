import { useMemo, useState } from "react";
import { Mail, Trash2 } from "lucide-react";
import { useFinance } from "../store.jsx";
import { hasMicrosoft, hasGoogle, hasImap } from "../config.js";
import { loadAccounts, saveAccounts, connect, disconnect, scan, dismissed, dismiss } from "../email/accounts.js";
import { IMAP_PRESETS, presetFor } from "../email/imap.js";
import { parseEmail } from "../email/parser.js";
import { sampleEmails } from "../sampleData.js";
import { CATEGORIES, money, fmtDay } from "../util.js";
import { Panel, Modal } from "./parts.jsx";

const PROVIDER_LABEL = { microsoft: "Outlook / MSN", google: "Gmail", imap: "IMAP" };

/** Connect mailboxes, scan them, then review what Kitty found before anything is added. */
export default function EmailImport() {
  const fin = useFinance();
  const [accounts, setAccounts] = useState(loadAccounts);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(null);
  const [found, setFound] = useState(null); // null | items
  const [imapOpen, setImapOpen] = useState(false);
  const [askPassword, setAskPassword] = useState(null); // imap account needing a password for this scan
  const [days, setDays] = useState(60);

  const real = fin.mode === "account"; // real mailboxes need a signed-in account
  const update = (xs) => { setAccounts(xs); saveAccounts(xs); };
  const skip = useMemo(() => new Set([...dismissed(), ...fin.data.bills.map((b) => b.external_id).filter(Boolean),
    ...fin.data.appointments.map((a) => a.external_id).filter(Boolean)]), [fin.data]);

  const add = async (provider) => {
    setError(null);
    try {
      setBusy("Waiting for sign-in…");
      const a = await connect[provider]();
      update([...accounts.filter((x) => x.address !== a.address), a]);
    } catch (e) { setError(e.message || String(e)); }
    setBusy("");
  };

  const scanAll = async (passwords = {}) => {
    const needs = accounts.find((a) => a.provider === "imap" && !passwords[a.address]);
    if (needs) { setAskPassword({ acct: needs, passwords }); return; }
    setError(null); setFound(null);
    const items = [], problems = [];
    for (const a of accounts) {
      try { items.push(...(await scan(a, { days, password: passwords[a.address], skip, onProgress: setBusy }))); }
      catch (e) { problems.push(`${a.address}: ${e.message || e}`); }
    }
    setBusy("");
    if (problems.length) setError(problems.join("\n"));
    setFound(items);
  };

  const tryDemo = () => {
    setFound(sampleEmails().filter((e) => !skip.has(e.id)).map(parseEmail).filter(Boolean));
  };

  return (
    <Panel title="Email">
      <p className="small muted" style={{ marginTop: 0 }}>Kitty reads your inbox (read-only) for bills, statements and appointments. You review everything before it's added. Email is read in your browser and isn't stored.</p>

      {accounts.length > 0 && (
        <div className="list" style={{ marginBottom: 10 }}>
          {accounts.map((a) => (
            <div className="item" key={a.address}>
              <div className="icon-badge"><Mail size={18} aria-hidden="true" /></div>
              <div className="grow"><div className="title">{a.address}</div><div className="small muted">{PROVIDER_LABEL[a.provider]}{a.host ? ` · ${a.host}` : ""}</div></div>
              <button className="btn sm" title="Disconnect" onClick={async () => { await disconnect(a).catch(() => {}); update(accounts.filter((x) => x !== a)); }}>
                <Trash2 size={16} aria-hidden="true" /><span className="sr-only">Disconnect {a.address}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="stack" style={{ gap: 8 }}>
        <button className="btn block" disabled={!!busy || !real || !hasMicrosoft} onClick={() => add("microsoft")}>Connect Outlook, Hotmail or MSN</button>
        <button className="btn block" disabled={!!busy || !real || !hasGoogle} onClick={() => add("google")}>Connect Gmail</button>
        <button className="btn block" disabled={!!busy || !real || !hasImap} onClick={() => setImapOpen(true)}>Connect Yahoo, iCloud or other email</button>
        {!real ? (
          <p className="tiny muted" style={{ margin: 0 }}>Sign in to connect your real email. Until then, try the sample emails below.</p>
        ) : (!hasMicrosoft || !hasGoogle) && (
          <p className="tiny muted" style={{ margin: 0 }}>
            {!hasMicrosoft ? "Outlook sign-in switches on once Kitty's Microsoft app ID is added. " : ""}
            {!hasGoogle ? "Gmail sign-in switches on once Kitty's Google app ID is added." : ""}
          </p>
        )}
      </div>

      <div className="row" style={{ marginTop: 14, flexWrap: "wrap" }}>
        {real && accounts.length > 0 && (
          <>
            <label className="row small" style={{ gap: 6 }}>Look back
              <select className="input" style={{ width: "auto", padding: "6px 8px" }} value={days} onChange={(e) => setDays(+e.target.value)}>
                {[30, 60, 90, 180].map((d) => <option key={d} value={d}>{d} days</option>)}
              </select>
            </label>
            <button className="btn primary" disabled={!!busy} onClick={() => scanAll()}>Find bills in my email</button>
          </>
        )}
        <button className="linkbtn" onClick={tryDemo}>Try it on sample emails</button>
      </div>

      {busy && <p className="small muted" role="status">{busy}</p>}
      {error && <div className="notice error" style={{ marginTop: 10, whiteSpace: "pre-line" }}>{error}</div>}
      {found && <Review items={found} onDone={() => setFound(null)} />}
      {imapOpen && <ImapForm onClose={() => setImapOpen(false)} onSave={(a) => { update([...accounts.filter((x) => x.address !== a.address), a]); setImapOpen(false); }} />}
      {askPassword && (
        <PasswordPrompt acct={askPassword.acct} onClose={() => setAskPassword(null)}
          onSubmit={(pw) => { const p = { ...askPassword.passwords, [askPassword.acct.address]: pw }; setAskPassword(null); scanAll(p); }} />
      )}
    </Panel>
  );
}

function Review({ items: initial, onDone }) {
  const fin = useFinance();
  const [items, setItems] = useState(() => initial.map((i) => ({ ...i, keep: !!(i.date && (i.kind === "appointment" || i.amount != null)) })));
  const set = (k, patch) => setItems(items.map((x) => (x.emailId === k ? { ...x, ...patch } : x)));
  if (!items.length) return <div className="notice" style={{ marginTop: 12 }}>No new bills or appointments found. <button className="linkbtn" onClick={onDone}>OK</button></div>;

  const addSelected = async () => {
    for (const i of items.filter((x) => x.keep && x.date)) {
      if (i.kind === "bill") {
        await fin.addBill({ name: i.name, category: i.category, amount: i.amount ?? 0, due_date: i.date, autopay: i.autopay, remind: !i.autopay,
          source: "email", source_detail: i.from.slice(0, 200), external_id: i.emailId });
      } else {
        await fin.addAppointment({ title: i.name, starts_at: i.startsAt || new Date(i.date + "T09:00").toISOString(), note: i.amount ? `About ${money(i.amount)}` : null,
          source: "email", external_id: i.emailId });
      }
    }
    dismiss(items.map((i) => i.emailId));
    onDone();
  };

  return (
    <div style={{ marginTop: 14 }}>
      <div className="group-label">Found {items.length}. Untick anything that isn't right.</div>
      <div className="list">
        {items.map((i) => (
          <div className="item" key={i.emailId} style={{ alignItems: "flex-start" }}>
            <input type="checkbox" aria-label={`Add ${i.name}`} checked={i.keep} disabled={!i.date} onChange={(e) => set(i.emailId, { keep: e.target.checked })} style={{ marginTop: 4 }} />
            <div className="grow">
              <input className="input" style={{ padding: "4px 8px", fontWeight: 600 }} value={i.name} onChange={(e) => set(i.emailId, { name: e.target.value })} aria-label="Name" />
              <div className="small muted" style={{ marginTop: 4 }}>{i.kind === "appointment" ? "Appointment" : i.category}{i.autopay ? " · autopay" : ""} · “{i.subject.slice(0, 70)}”</div>
              {i.kind === "bill" && (
                <select className="input" style={{ padding: "4px 8px", marginTop: 4, width: "auto" }} value={i.category} onChange={(e) => set(i.emailId, { category: e.target.value })} aria-label="Type">
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              )}
            </div>
            <div style={{ textAlign: "right" }} className="small">
              {i.amount != null && <div className="num" style={{ fontWeight: 650 }}>{money(i.amount)}</div>}
              {i.date ? <div className="muted">{fmtDay(i.date)}</div> : <input type="date" className="input" style={{ padding: "4px 6px", width: 140 }} aria-label="Due date" onChange={(e) => set(i.emailId, { date: e.target.value, keep: true })} />}
            </div>
          </div>
        ))}
      </div>
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
        <button className="btn" onClick={() => { dismiss(items.map((i) => i.emailId)); onDone(); }}>Skip all</button>
        <button className="btn primary" disabled={!items.some((i) => i.keep && i.date)} onClick={addSelected}>Add {items.filter((i) => i.keep && i.date).length} to Kitty</button>
      </div>
    </div>
  );
}

function ImapForm({ onSave, onClose }) {
  const [address, setAddress] = useState("");
  const [preset, setPreset] = useState(IMAP_PRESETS[0]);
  const [host, setHost] = useState(IMAP_PRESETS[0].host);
  const pickAddress = (v) => { setAddress(v); const p = presetFor(v); if (p) { setPreset(p); setHost(p.host); } };
  return (
    <Modal title="Connect another email" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); onSave({ provider: "imap", address: address.trim(), host: host.trim() }); }}>
        <label className="field">Email address<input type="email" required autoFocus value={address} onChange={(e) => pickAddress(e.target.value)} /></label>
        <label className="field">Provider
          <select value={preset.label} onChange={(e) => { const p = IMAP_PRESETS.find((x) => x.label === e.target.value); setPreset(p); setHost(p.host); }}>
            {IMAP_PRESETS.map((p) => <option key={p.label}>{p.label}</option>)}
          </select>
        </label>
        {preset.label === "Other" && <label className="field">IMAP server<input required value={host} onChange={(e) => setHost(e.target.value)} placeholder="imap.example.com" /></label>}
        <div className="notice small">
          You'll need an <b>app password</b>, a separate password made just for Kitty, not your normal one. {preset.help ? <a href={preset.help} target="_blank" rel="noreferrer">How to make one for {preset.label}</a> : "Your provider's help pages explain how."} Kitty asks for it each time it checks and never stores it.
        </div>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!address || !host}>Add</button>
        </div>
      </form>
    </Modal>
  );
}

function PasswordPrompt({ acct, onSubmit, onClose }) {
  const [pw, setPw] = useState("");
  return (
    <Modal title={`App password for ${acct.address}`} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); onSubmit(pw.replace(/\s+/g, "")); }}>
        <label className="field">App password<input type="password" autoFocus required autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <p className="tiny muted" style={{ margin: 0 }}>Used once to read your inbox, then forgotten.</p>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!pw}>Read inbox</button>
        </div>
      </form>
    </Modal>
  );
}
