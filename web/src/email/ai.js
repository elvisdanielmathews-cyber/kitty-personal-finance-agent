// Asks Kitty's server (which asks Claude) to tell real bills from ads. Returns null when that's switched off,
// so the built-in rules take over.
import { accessToken } from "../supabase.js";
import { looksLikeAd, displayName, parseEmail } from "./parser.js";

let enabled; // undefined until checked
export async function aiEnabled() {
  if (enabled !== undefined) return enabled;
  try { enabled = !!(await (await fetch("/api/classify")).json()).enabled; } catch { enabled = false; }
  return enabled;
}

const BATCH = 15;

/** Emails -> parsed items, or null if AI reading isn't available. Obvious ads are dropped before anything is sent. */
export async function classifyWithAI(emails, onProgress) {
  if (!(await aiEnabled())) return null;
  const token = await accessToken();
  if (!token) return null;
  const candidates = emails.filter((e) => !looksLikeAd(`${displayName(e.from || "")}\n${e.subject}\n${e.text}`.toLowerCase(), { promoFolder: e.promo }));
  const items = [];
  for (let i = 0; i < candidates.length; i += BATCH) {
    const batch = candidates.slice(i, i + BATCH);
    onProgress?.(`Reading emails with AI (${Math.min(i + BATCH, candidates.length)} of ${candidates.length})…`);
    const r = await fetch("/api/classify", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ emails: batch.map((e) => ({ id: e.id, from: e.from, subject: e.subject, received: new Date(e.received).toISOString(), text: e.text })) }),
    });
    if (!r.ok) {
      if (i === 0) return null; // fall back to the rules for everything
      items.push(...batch.map(parseEmail).filter(Boolean)); // and for just this batch
      continue;
    }
    const byId = new Map(batch.map((e) => [e.id, e]));
    for (const x of (await r.json()).results || []) {
      const e = byId.get(x.id);
      if (!e || x.kind === "none") continue;
      const date = (x.due_date || x.starts_at || "").slice(0, 10) || null;
      if (x.kind === "bill" && !(x.amount > 0)) continue;
      items.push({
        emailId: e.id, subject: e.subject || "", from: e.from || "", kind: x.kind,
        name: (x.payee || displayName(e.from || "") || "Bill").slice(0, 60), category: x.category || "Other",
        amount: x.amount ?? null, date, startsAt: x.starts_at && /T\d/.test(x.starts_at) ? new Date(x.starts_at).toISOString() : null,
        autopay: !!x.autopay, dateGuessed: !x.sure,
      });
    }
  }
  return items;
}
