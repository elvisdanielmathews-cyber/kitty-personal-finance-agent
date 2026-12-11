import { useEffect, useMemo, useState } from "react";
import { Mail, Trash2 } from "lucide-react";
import { useFinance } from "../store.jsx";
import { hasMicrosoft, hasGoogle, hasImap } from "../config.js";
import { loadAccounts, saveAccounts, syncAccounts, connect, disconnect, scan, dismissed, dismiss, undismiss } from "../email/accounts.js";
import { aiEnabled } from "../email/ai.js";
import { autoAddOn, setAutoAdd, sortAndAdd, addItems, undoItems, loadPending, savePending, markScanned } from "../email/autoImport.js";
import { IMAP_PRESETS, presetFor } from "../email/imap.js";
import { parseEmail } from "../email/parser.js";
import { sampleEmails } from "../sampleData.js";
import { CATEGORIES, money } from "../util.js";
import { Panel, Modal } from "./parts.jsx";

const PROVIDER_LABEL = { microsoft: "Outlook / MSN", google: "Gmail", imap: "IMAP" };

/** Connect mailboxes and scan them. Sure matches are added right away (with Undo); unclear ones wait for review. */
export default function EmailImport() {
  const fin = useFinance();
  const [accounts, setAccounts] = useState(loadAccounts);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(null);
  const [found, setFound] = useState(() => { const p = loadPending(); return p.length ? p : null; }); // null | items to review
  const [added, setAdded] = useState(null); // last auto-add, for Undo
  const [auto, setAuto] = useState(autoAddOn);
  const [imapOpen, setImapOpen] = useState(false);
  const [askPassword, setAskPassword] = useState(null); // imap account needing a password for this scan
  const [days, setDays] = useState(90);

  const real = fin.mode === "account"; // real mailboxes need a signed-in account
  const update = (xs) => { setAccounts(xs); saveAccounts(xs); };
  // Pick up the mailboxes saved on this Kitty account (connected earlier, or on another device).
  useEffect(() => { if (real) syncAccounts().then(setAccounts); }, [real]);
  const [ai, setAi] = useState(false);
  useEffect(() => { if (real) aiEnabled().then(setAi); }, [real]);
  const fromEmail = [...fin.data.bills.filter((b) => b.source === "email" && !b.paid_at), ...fin.data.appointments.filter((a) => a.source === "email")];
  const [confirmClear, setConfirmClear] = useState(false);
  // Take out everything that came from email, so a fresh scan can sort it again.
  const clearFromEmail = async () => {
    setConfirmClear(false); setAdded(null); setFound(null);
    setBusy(`Removing ${fromEmail.length} items…`);
    for (const x of fromEmail) await ("due_date" in x ? fin.deleteBill(x.id) : fin.deleteAppointment(x.id));
    undismiss(fromEmail.map((x) => x.external_id).filter(Boolean));
    savePending([]);
    localStorage.removeItem("kitty.lastEmailScan");
    setBusy("");
  };
  const skip = useMemo(() => new Set([...dismissed(), ...loadPending().map((i) => i.emailId), ...fin.data.bills.map((b) => b.external_id).filter(Boolean),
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
    setError(null); setAdded(null);
    const items = [...loadPending()], problems = [];
    for (const a of accounts) {
      try { items.push(...(await scan(a, { days, password: passwords[a.address], skip, onProgress: setBusy }))); }
      catch (e) { problems.push(`${a.address}: ${e.message || e}`); }
    }
    markScanned();
    if (problems.length) setError(problems.join("\n"));
    await finish(items);
  };

  // Add the sure ones, keep the rest for review.
  const finish = async (items) => {
    setBusy(auto ? "Adding what Kitty found…" : "");
    const r = await sortAndAdd(fin, items, { auto });
    setBusy("");
    savePending(r.review);
    setAdded(r.count ? r : null);
    setFound(r.review.length || !r.count ? r.review : null);
  };

  const tryDemo = () => {
    setAdded(null);
    finish(sampleEmails().filter((e) => !skip.has(e.id)).map(parseEmail).filter(Boolean));
  };

  const undo = async () => {
    const a = added; setAdded(null);
    await undoItems(fin, a.added);
  };

  return (
    <Panel title="Email">
      <p className="small muted" style={{ marginTop: 0 }}>Kitty reads your email (read-only) for bills, statements and appointments and skips ads and promotions. Email isn't stored.
        {ai && " Emails that look like bills are read by Claude (Anthropic's AI) to pick out the payee, amount and due date."}</p>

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
          <p className="tiny muted" style={{ margin: 0 }}>Sign in to connect your real email. This preview has sample emails to try below.</p>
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
        {!real && <button className="linkbtn" onClick={tryDemo}>Try it on sample emails</button>}
      </div>

      <label className="row small" style={{ gap: 8, marginTop: 12, alignItems: "flex-start" }}>
        <input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); setAutoAdd(e.target.checked); }} style={{ marginTop: 3 }} />
        <span>Add bills automatically when Kitty finds a clear amount and due date. Unclear ones still wait for you.
          {auto && accounts.some((a) => a.provider === "microsoft") && <span className="muted"> Outlook is also checked each time you open Kitty.</span>}</span>
      </label>

      {real && fromEmail.length > 0 && (
        <div className="row small" style={{ marginTop: 10, flexWrap: "wrap", gap: 8 }}>
          {!confirmClear ? (
            <button className="linkbtn" disabled={!!busy} onClick={() => setConfirmClear(true)}>Remove the {fromEmail.length} {fromEmail.length === 1 ? "item" : "items"} Kitty added from email</button>
          ) : (
            <>
              <span>Remove {fromEmail.length} unpaid bills and appointments that came from email? Bills you added yourself stay.</span>
              <button className="btn sm" onClick={() => setConfirmClear(false)}>Cancel</button>
              <button className="btn sm primary" onClick={clearFromEmail}>Yes, remove them</button>
            </>
          )}
        </div>
      )}
      {busy && <p className="small muted" role="status">{busy}</p>}
      {error && <div className="notice error" style={{ marginTop: 10, whiteSpace: "pre-line" }}>{error}</div>}
      {added && (
        <div className="notice" role="status" style={{ marginTop: 12 }}>
          Added {added.count} {added.count === 1 ? "item" : "items"} to Kitty automatically. <button className="linkbtn" onClick={undo}>Undo</button>
        </div>
      )}
      {found && <Review items={found} onDone={() => { savePending([]); setFound(null); }} />}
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
  const [items, setItems] = useState(() => initial.map((i) => ({ ...i, keep: !!(i.date && i.dateGuessed && i.amount != null) })));
  const set = (k, patch) => setItems(items.map((x) => (x.emailId === k ? { ...x, ...patch } : x)));
  if (!items.length) return <div className="notice" style={{ marginTop: 12 }}>No new bills or appointments found. <button className="linkbtn" onClick={onDone}>OK</button></div>;

  const addSelected = async () => {
    await addItems(fin, items.filter((x) => x.keep && x.date));
    dismiss(items.map((i) => i.emailId));
    onDone();
  };

  return (
    <div style={{ marginTop: 14 }}>
      <div className="group-label">{items.length} {items.length === 1 ? "email needs" : "emails need"} a look. Kitty wasn't sure about the amount or date, or the due date has passed. Tick the ones to add.</div>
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
              <div className={i.date && !i.dateGuessed ? "muted" : "tiny muted"} style={{ marginTop: 2 }}>
                {!i.date ? "No due date found. Pick one:" : i.dateGuessed ? "Kitty's guess, check it:" : i.kind === "appointment" ? "On" : "Due"}
              </div>
              <input type="date" className="input" style={{ padding: "4px 6px", width: 150 }} value={i.date || ""}
                aria-label={i.kind === "appointment" ? "Date" : "Due date"}
                onChange={(e) => set(i.emailId, { date: e.target.value, dateGuessed: false, keep: !!e.target.value })} />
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
