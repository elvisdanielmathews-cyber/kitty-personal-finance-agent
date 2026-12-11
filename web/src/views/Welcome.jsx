import { useState } from "react";
import Kitty from "../Kitty.jsx";
import { hasSupabase, config } from "../config.js";
import { signInWith, sendMagicLink } from "../supabase.js";

const MicrosoftLogo = () => (
  <svg width="18" height="18" viewBox="0 0 21 21" aria-hidden="true"><path fill="#F25022" d="M0 0h10v10H0z"/><path fill="#7FBA00" d="M11 0h10v10H11z"/><path fill="#00A4EF" d="M0 11h10v10H0z"/><path fill="#FFB900" d="M11 11h10v10H11z"/></svg>
);
const GoogleLogo = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>
);

/** Minimal welcome / sign-in screen. */
/** A failed or expired sign-in link comes back as #error=...&error_description=... (or ?error=...). */
function linkError() {
  const p = new URLSearchParams(window.location.hash.replace(/^#\/?/, "") || window.location.search.slice(1));
  const q = new URLSearchParams(window.location.search.slice(1));
  const code = p.get("error_code") || q.get("error_code");
  const desc = p.get("error_description") || q.get("error_description");
  if (!code && !desc) return null;
  window.history.replaceState(null, "", window.location.pathname);
  if (code === "otp_expired") return "That sign-in link has expired or was already used. Some email apps open links to scan them, which uses them up. Enter your email below to get a fresh link, then open it right away.";
  return `Sign-in didn't work: ${(desc || code).replace(/\+/g, " ")}. Please request a new link.`;
}

export default function Welcome({ onSample }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState(() => ({ busy: false, msg: null, error: linkError() }));

  const run = async (fn) => {
    setState({ busy: true, msg: null, error: null });
    try { const msg = await fn(); setState({ busy: false, msg: msg || null, error: null }); }
    catch (e) { setState({ busy: false, msg: null, error: e.message || String(e) }); }
  };

  return (
    <div className="welcome">
      <div className="welcome-card">
        <div style={{ display: "grid", placeItems: "center" }}><Kitty size={150} /></div>
        <h1>Kitty</h1>
        <p className="muted" style={{ margin: "0 0 10px" }}>Your bills, cards and appointments in one calm place, with a reminder before anything is due.</p>

        {hasSupabase ? (
          <>
            {config.authProviders.includes("azure") && <button className="btn block" disabled={state.busy} onClick={() => run(() => signInWith("azure"))}><MicrosoftLogo />Continue with Microsoft</button>}
            {config.authProviders.includes("google") && <button className="btn block" disabled={state.busy} onClick={() => run(() => signInWith("google"))}><GoogleLogo />Continue with Google</button>}
            {config.authProviders.length > 0 && <div className="divider">or</div>}
            <form className="stack" style={{ gap: 8 }} onSubmit={(e) => { e.preventDefault(); run(async () => { await sendMagicLink(email); return `Check ${email} for a sign-in link (look in Junk too). Open it on this device.`; }); }}>
              <label className="sr-only" htmlFor="em">Email</label>
              <input id="em" className="input" type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              <button className="btn primary block" disabled={state.busy}>Email me a sign-in link</button>
            </form>
            <button className="linkbtn" style={{ marginTop: 6 }} onClick={onSample}>Just look around with sample data</button>
          </>
        ) : (
          <>
            <button className="btn primary block" onClick={onSample}>Try Kitty with sample data</button>
            <p className="tiny muted" style={{ margin: 0 }}>Sign-in with Microsoft, Google or email turns on once this site is connected to its database.</p>
          </>
        )}
        {state.msg && <div className="notice" role="status">{state.msg}</div>}
        {state.error && <div className="notice error" role="alert">{state.error}</div>}
        <p className="tiny muted" style={{ marginTop: 12 }}>Kitty only reads your email, never sends or deletes it. Your data is visible to you alone.</p>
      </div>
    </div>
  );
}
