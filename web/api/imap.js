// Vercel serverless function: reads recent bill-like emails from an IMAP mailbox (Yahoo, iCloud, AOL, ...).
// Browsers can't speak IMAP, so the site sends the app password here over HTTPS for a single read.
// Nothing is stored or logged. Only signed-in Kitty users may call it, and only public mail servers on port 993.
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { lookup } from "node:dns/promises";
import net from "node:net";

const TERMS = ["bill", "statement", "invoice", "payment", "due", "premium", "autopay", "mortgage", "HOA", "tax",
  "installment", "subscription", "renewal", "appointment", "visit", "receipt", "reminder"];
const MAX_MESSAGES = 75;

export const config = { maxDuration: 60 };

function isPrivate(ip) {
  if (net.isIPv6(ip)) return /^(::1|fc|fd|fe80|::ffff:(10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\.)/i.test(ip) || ip === "::";
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

// Public project URL and publishable key (same as web/.env.production); Vercel settings can override them.
const DEFAULT_URL = "https://sgsyyopppcteovprydpl.supabase.co";
const DEFAULT_KEY = "sb_publishable_y2rWO9WKG92Exi2CtBFWpA_JOWtWVXL";

async function signedIn(req) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_KEY;
  const token = (req.headers.authorization || "").replace(/^Bearer /i, "");
  if (!url || !key || !token) return false;
  const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  return r.ok;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });
  if (!(await signedIn(req))) return res.status(401).json({ error: "Please sign in to Kitty first." });

  const { host, user, password, days } = req.body || {};
  if (typeof host !== "string" || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) || typeof user !== "string" || typeof password !== "string" || !password) {
    return res.status(400).json({ error: "Email address, server and app password are required." });
  }
  try {
    const { address } = await lookup(host);
    if (isPrivate(address)) return res.status(400).json({ error: "That mail server isn't allowed." });
  } catch {
    return res.status(400).json({ error: `Couldn't find the mail server ${host}.` });
  }

  const client = new ImapFlow({ host, port: 993, secure: true, auth: { user, pass: password }, logger: false, socketTimeout: 30000 });
  try {
    await client.connect();
  } catch (e) {
    const auth = e.authenticationFailed || /auth|login|credential/i.test(String(e.responseText || e.message));
    return res.status(auth ? 401 : 502).json({ error: auth ? "The mail server didn't accept that address and app password." : `Couldn't connect to ${host}.` });
  }
  try {
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const since = new Date(Date.now() - Math.min(Math.max(Number(days) || 60, 1), 365) * 86400000);
      const uids = (await client.search({ since, or: TERMS.map((t) => ({ subject: t })) }, { uid: true })) || [];
      const pick = uids.slice(-MAX_MESSAGES);
      const emails = [];
      if (pick.length) {
        for await (const m of client.fetch(pick, { uid: true, source: true }, { uid: true })) {
          const p = await simpleParser(m.source);
          emails.push({
            id: `imap:${user.toLowerCase()}:${m.uid}`,
            from: p.from?.text || "",
            subject: p.subject || "",
            received: (p.date || new Date()).toISOString(),
            text: (p.text || (p.html ? String(p.html).replace(/<[^>]+>/g, " ") : "")).slice(0, 8000),
          });
        }
      }
      emails.sort((a, b) => (a.received < b.received ? 1 : -1));
      return res.status(200).json({ emails });
    } finally {
      lock.release();
    }
  } catch {
    return res.status(502).json({ error: "Reading the inbox failed. Please try again." });
  } finally {
    await client.logout().catch(() => {});
  }
}
