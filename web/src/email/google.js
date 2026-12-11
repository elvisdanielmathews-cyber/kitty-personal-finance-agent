// Gmail, read-only (gmail.readonly). Uses Google's sign-in pop-up; the access token lives in memory only.
import { config } from "../config.js";
import { htmlToText } from "./parser.js";

const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const tokens = new Map(); // address -> { token, expires }

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.onload = resolve;
    s.onerror = () => reject(new Error("Couldn't load Google sign-in. Check your connection or ad blocker."));
    document.head.appendChild(s);
  });
}

async function requestToken(hint, prompt) {
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: config.googleClientId, scope: SCOPE, hint,
      callback: (r) => (r.error ? reject(new Error(r.error_description || r.error)) : resolve(r)),
      error_callback: (e) => reject(new Error(e.message || "Google sign-in was closed.")),
    });
    client.requestAccessToken({ prompt });
  });
}

const api = async (path, token) => {
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/" + path, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Gmail said ${r.status}. Try reconnecting.`);
  return r.json();
};

export async function connectGoogle() {
  const r = await requestToken(undefined, "consent");
  if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) throw new Error("Kitty needs permission to read your mail. Please tick the box on Google's screen.");
  const profile = await api("profile", r.access_token);
  tokens.set(profile.emailAddress, { token: r.access_token, expires: Date.now() + (r.expires_in - 60) * 1000 });
  return { provider: "google", address: profile.emailAddress };
}

async function token(acct) {
  const t = tokens.get(acct.address);
  if (t && t.expires > Date.now()) return t.token;
  const r = await requestToken(acct.address, "");
  tokens.set(acct.address, { token: r.access_token, expires: Date.now() + (r.expires_in - 60) * 1000 });
  return r.access_token;
}

export function gmailQuery(days) {
  const terms = ["bill", "statement", "invoice", '"amount due"', '"payment due"', '"due date"', '"minimum payment"', "premium", "autopay",
    "mortgage", "HOA", '"property tax"', "installment", "subscription", "renewal", "renew", "appointment", '"your visit"',
    "balance", '"amount owed"', "policy", "loan", "membership", "charge", "receipt", "reminder", "scheduled", "autopay"];
  return `newer_than:${days}d (${terms.join(" OR ")}) -category:promotions -category:social`;
}

const b64 = (s) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};
function bodyText(part) {
  const parts = [];
  (function walk(p) { if (!p) return; parts.push(p); (p.parts || []).forEach(walk); })(part);
  const plain = parts.find((p) => p.mimeType === "text/plain" && p.body?.data);
  if (plain) return b64(plain.body.data);
  const html = parts.find((p) => p.mimeType === "text/html" && p.body?.data);
  return html ? htmlToText(b64(html.body.data)) : "";
}

export async function fetchGoogle(acct, days, onProgress) {
  const access = await token(acct);
  const list = await api(`messages?${new URLSearchParams({ q: gmailQuery(days), maxResults: "150" })}`, access);
  const out = [];
  const ids = list.messages || [];
  for (let i = 0; i < ids.length; i++) {
    onProgress?.(`Reading ${acct.address} (${i + 1} of ${ids.length})`);
    const m = await api(`messages/${ids[i].id}?format=full`, access);
    const h = (n) => m.payload.headers.find((x) => x.name.toLowerCase() === n)?.value || "";
    out.push({ id: "gmail:" + m.id, from: h("from"), subject: h("subject"), received: new Date(+m.internalDate), text: bodyText(m.payload) });
  }
  return out;
}

export function disconnectGoogle(acct) {
  const t = tokens.get(acct.address);
  if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t.token);
  tokens.delete(acct.address);
}
