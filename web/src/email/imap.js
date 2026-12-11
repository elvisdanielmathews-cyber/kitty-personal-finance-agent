// Yahoo, iCloud, AOL and any other mailbox that offers IMAP with an app password.
// Browsers can't speak IMAP, so the site's server function (api/imap.js) reads the mail and hands it back.
// The password is sent over HTTPS for that one read and is never stored.
import { accessToken } from "../supabase.js";

export const IMAP_PRESETS = [
  { label: "Yahoo Mail", host: "imap.mail.yahoo.com", domains: ["yahoo.com", "ymail.com", "rocketmail.com"], help: "https://help.yahoo.com/kb/SLN15241.html" },
  { label: "iCloud Mail", host: "imap.mail.me.com", domains: ["icloud.com", "me.com", "mac.com"], help: "https://support.apple.com/102654" },
  { label: "AOL Mail", host: "imap.aol.com", domains: ["aol.com"], help: "https://help.aol.com/articles/Create-and-manage-app-password" },
  { label: "Gmail (app password)", host: "imap.gmail.com", domains: [], help: "https://support.google.com/accounts/answer/185833" },
  { label: "Zoho Mail", host: "imap.zoho.com", domains: ["zoho.com"] },
  { label: "Fastmail", host: "imap.fastmail.com", domains: ["fastmail.com", "fastmail.fm"] },
  { label: "Comcast / Xfinity", host: "imap.comcast.net", domains: ["comcast.net"] },
  { label: "GMX", host: "imap.gmx.com", domains: ["gmx.com", "gmx.us"] },
  { label: "Other", host: "", domains: [] },
];

export function presetFor(address) {
  const domain = address.split("@")[1]?.toLowerCase() || "";
  return IMAP_PRESETS.find((p) => p.domains.includes(domain));
}

export async function fetchImap({ address, host }, password, days) {
  const token = await accessToken();
  const r = await fetch("/api/imap", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ host, user: address, password, days }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `The mail server said ${r.status}.`);
  return j.emails.map((e) => ({ ...e, received: new Date(e.received) }));
}
