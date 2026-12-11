// Which mailboxes the user connected, kept in this browser (no passwords or tokens here).
import { connectGoogle, fetchGoogle, disconnectGoogle } from "./google.js";
import { fetchImap } from "./imap.js";
import { parseEmail } from "./parser.js";

const KEY = "kitty.mailAccounts";
const DISMISSED = "kitty.dismissedEmails";

export const loadAccounts = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
export const saveAccounts = (xs) => localStorage.setItem(KEY, JSON.stringify(xs));
export const dismissed = () => { try { return new Set(JSON.parse(localStorage.getItem(DISMISSED)) || []); } catch { return new Set(); } };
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
  return emails
    .map((e) => ({ ...e, id: scope && !e.id.startsWith("imap:") ? scope + e.id : e.id }))
    .filter((e) => !skip.has(e.id))
    .map(parseEmail)
    .filter(Boolean);
}
