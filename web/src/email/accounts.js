// Which mailboxes the user connected, kept in this browser (no passwords or tokens here).
import { connectGoogle, fetchGoogle, disconnectGoogle } from "./google.js";
import { fetchImap } from "./imap.js";
import { parseEmail } from "./parser.js";
import { classifyWithAI } from "./ai.js";
import { applyRules, adoptRemoteRules } from "./rules.js";
import { supabase } from "../supabase.js";

const KEY = "kitty.mailAccounts";
const DISMISSED = "kitty.dismissedEmails";

export const loadAccounts = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };

// The list of connected mailboxes (provider and address only, never passwords or tokens) is also kept on the
// Kitty account, so it's still there after logging out and back in, or on another device.
const listOnly = (xs) => xs.map(({ provider, address, accountId, host }) => ({ provider, address, accountId: accountId ?? null, host: host ?? null }));
async function saveRemote(xs) {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  if (data.session) await supabase.auth.updateUser({ data: { mail_accounts: listOnly(xs) } });
}

export function saveAccounts(xs) {
  localStorage.setItem(KEY, JSON.stringify(xs));
  saveRemote(xs).catch(() => {});
}

/** The signed-in user's mailboxes, from their Kitty account (falls back to this browser's copy when offline). */
export async function syncAccounts() {
  const local = loadAccounts();
  if (!supabase) return local;
  try {
    const { data } = await supabase.auth.getUser();
    if (!data?.user) return local;
    adoptRemoteRules(data.user);
    const remote = data.user.user_metadata?.mail_accounts;
    if (!Array.isArray(remote)) { if (local.length) await saveRemote(local); return local; }
    localStorage.setItem(KEY, JSON.stringify(remote));
    return remote;
  } catch { return local; }
}

/** On log out: forget this browser's copy so the next person to sign in here doesn't see it. */
export function forgetLocalAccounts() {
  ["kitty.mailAccounts", "kitty.pendingEmails", "kitty.lastEmailScan", "kitty.senderRules"].forEach((k) => localStorage.removeItem(k));
}
export const dismissed = () => { try { return new Set(JSON.parse(localStorage.getItem(DISMISSED)) || []); } catch { return new Set(); } };
export const undismiss = (ids) => { const out = new Set(ids); localStorage.setItem(DISMISSED, JSON.stringify([...dismissed()].filter((x) => !out.has(x)))); };
export const dismiss = (ids) => localStorage.setItem(DISMISSED, JSON.stringify([...new Set([...dismissed(), ...ids])].slice(-2000)));

// Microsoft's sign-in library is large, so it loads only when someone uses it.
const ms = () => import("./microsoft.js");
export const connect = { microsoft: async () => (await ms()).connectMicrosoft(), google: connectGoogle };

export async function disconnect(acct) {
  if (acct.provider === "microsoft") await (await ms()).disconnectMicrosoft(acct);
  if (acct.provider === "google") disconnectGoogle(acct);
}

/** Reads one mailbox and returns the bills and appointments found, skipping ones already handled. */
export async function scan(acct, { days, password, skip, onProgress, silent }) {
  let emails;
  if (acct.provider === "microsoft") emails = await (await ms()).fetchMicrosoft(acct, days, onProgress, { silent });
  else if (acct.provider === "google") emails = await fetchGoogle(acct, days, onProgress);
  else { onProgress?.(`Reading ${acct.address}…`); emails = await fetchImap(acct, password, days); }
  const scope = acct.provider === "imap" ? `imap:${acct.address.toLowerCase()}:` : "";
  const fresh = emails
    .map((e) => ({ ...e, id: scope && !e.id.startsWith("imap:") ? scope + e.id : e.id }))
    .filter((e) => !skip.has(e.id));
  // Claude reads the candidates when the site has it switched on; otherwise the built-in rules do.
  const viaAI = await classifyWithAI(fresh, onProgress).catch(() => null);
  return applyRules(viaAI ?? fresh.map(parseEmail).filter(Boolean));
}
