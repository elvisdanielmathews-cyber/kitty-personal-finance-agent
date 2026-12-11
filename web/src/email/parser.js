// Rules that pull amount, due date and type out of bill and appointment emails.
// Runs in the browser: email text is never sent to Kitty's servers. Port of the iPhone app's EmailParser.

const CATEGORY_WORDS = [
  ["Insurance", ["dental", "vision", "medical", "health plan", "health insurance", "insurance", "premium", "policy"]],
  ["Housing", ["mortgage", "escrow", "hoa", "homeowners association", "association dues", "rent"]],
  ["Tax", ["property tax", "irs", "estimated tax", "tax payment", "franchise tax", "tax bill"]],
  ["Credit cards", ["credit card", "card statement", "card ending", "minimum payment", "statement balance"]],
  ["Auto", ["auto loan", "car payment", "vehicle", "auto finance", "motor"]],
  ["Installments", ["installment", "pay in 4", "pay-in-4", "affirm", "klarna", "afterpay", "financing plan"]],
  ["Utilities", ["electric", "energy", "power", "water", "sewer", "gas service", "utility", "internet", "wireless", "broadband", "trash"]],
  ["Subscriptions", ["subscription", "membership", "renewal", "renews", "monthly plan"]],
];
// "scheduled for" isn't here: payments get scheduled too ("your payment is scheduled for Dec 20").
const APPOINTMENT_WORDS = ["appointment", "your visit", "check-in time", "reservation confirmed"];
// An amount only counts when it sits right after bill wording, so "$20 off" in an ad doesn't.
const AMOUNT_LABELS = ["amount due", "total amount due", "total due", "balance due", "payment due", "minimum payment due", "minimum payment",
  "statement balance", "new balance", "current balance", "account balance", "you owe", "premium", "payment of", "payment amount",
  "bill of", "bill for", "bill amount", "bill total", "invoice total", "invoice amount", "amount of", "autopay of", "scheduled payment",
  "will be charged", "will be debited", "will be withdrawn", "renewal price", "renews at", "amount to be"];
// Words that mark a real bill (as opposed to a store or newsletter mentioning money).
const STRONG_BILL = ["amount due", "total due", "balance due", "payment due", "minimum payment", "statement balance", "due date",
  "pay by", "autopay", "automatic payment", "your bill", "your statement", "your invoice", "premium", "account ending", "account number",
  "policy number", "will be charged", "will be debited", "will be withdrawn", "renewal"];
// Marketing language. Two or more of these without real bill wording means it's an ad.
const PROMO_WORDS = ["% off", "sale", "shop now", "shop the", "deal", "save up to", "save $", "limited time", "offer", "coupon", "promo code",
  "free shipping", "discount", "cash back", "earn $", "get $", "sweepstakes", "black friday", "cyber monday", "new arrivals", "exclusive",
  "webinar", "newsletter", "pre-approved", "preapproved", "you're approved", "apply now", "gift card", "flash", "clearance", "bonus",
  "don't miss", "last chance", "ends tonight", "upgrade now", "starting at", "as low as", "trial", "view in browser"];
const DUE_WORDS = ["due", "pay by", "payment date", "will be withdrawn", "will be charged", "will be debited", "will be processed",
  "renews on", "will renew", "renewal date", "draft", "on or before", "scheduled for", "billing date", "charged on"];
const AUTOPAY_WORDS = ["autopay", "auto pay", "automatic payment", "will be withdrawn", "will be charged", "will be debited", "auto-draft", "auto-renew", "automatically renew"];
// Emails saying a payment already went through or are about an order, not a bill to pay.
const DONE_WORDS = ["payment received", "thank you for your payment", "thanks for your payment", "we received your payment",
  "payment confirmation", "payment was successful", "payment has been processed", "your order", "order confirmation", "has shipped", "refund"];

/** Words used to pick likely emails before downloading them (mail searches use these too). */
export const SEARCH_TERMS = ["bill", "statement", "invoice", "payment", "due", "premium", "autopay", "mortgage", "HOA", "tax",
  "installment", "subscription", "renewal", "renew", "appointment", "visit", "reminder", "balance", "amount", "policy",
  "loan", "account", "membership", "plan", "charge", "$"];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONEY = /\$\s?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?)/;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toNum = (s) => Number(String(s).replace(/,/g, ""));

export function categoryFor(lower) {
  const hit = CATEGORY_WORDS.find(([, words]) => words.some((w) => lower.includes(w)));
  return hit ? hit[0] : "Other";
}

/** The amount right after a label like "Amount due". With `loose`, falls back to the largest $ figure (appointments). */
export function amountIn(text, { loose = false } = {}) {
  for (const label of AMOUNT_LABELS) {
    const re = new RegExp(escapeRe(label) + "[^$\\n]{0,40}" + MONEY.source, "i");
    const m = text.match(re);
    if (m) return toNum(m[1]);
  }
  // "$119.00 will be debited", "$82.50 is due on ..."
  const after = text.match(new RegExp(MONEY.source + "[^$\\n]{0,25}(?:will be (?:charged|debited|withdrawn|drafted)|is due|due on|due by)", "i"));
  if (after) return toNum(after[1]);
  if (!loose) return null;
  const all = [...text.matchAll(new RegExp(MONEY.source, "g"))].map((m) => toNum(m[1])).filter((n) => n > 0);
  return all.length ? Math.max(...all) : null;
}

/** True when an email reads like marketing rather than a bill. */
export function looksLikeAd(lower, { promoFolder = false } = {}) {
  const promo = PROMO_WORDS.filter((w) => lower.includes(w)).length;
  const strong = STRONG_BILL.filter((w) => lower.includes(w)).length;
  if (promo >= 5) return true;
  if (promoFolder && strong < 2) return true; // Outlook's "Other" tab and similar
  return promo >= 2 && strong < 2;
}

const MONTH_NAME = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const DATE_PATTERNS = [
  // December 20, 2026 / Dec. 20 / Dec 20th 2026
  { re: new RegExp(`\\b${MONTH_NAME}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`, "i"),
    get: (m) => ({ mo: MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()), d: +m[2], y: m[3] ? +m[3] : null }) },
  // 20 December 2026
  { re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_NAME}(?:,?\\s+(\\d{4}))?`, "i"),
    get: (m) => ({ mo: MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()), d: +m[1], y: m[3] ? +m[3] : null }) },
  // 2026-12-20
  { re: /\b(\d{4})-(\d{2})-(\d{2})\b/, get: (m) => ({ y: +m[1], mo: +m[2] - 1, d: +m[3] }) },
  // 12/20/2026, 12/20/26, 12/20, 12-20-2026, 12.20.2026
  { re: /\b(\d{1,2})([\/.-])(\d{1,2})(?:\2(\d{4}|\d{2}))?\b(?![.\/-]?\d)/,
    get: (m) => ({ mo: +m[1] - 1, d: +m[3], y: m[4] ? (m[4].length === 2 ? 2000 + +m[4] : +m[4]) : m[2] === "/" ? null : NaN }) },
];
const TIME_RE = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/i;

/** Finds the earliest date in `s`, with an optional time right after it. */
function findDate(s, reference) {
  let best = null;
  for (const p of DATE_PATTERNS) {
    // The first match that is a real date (so "$12.50" doesn't hide a later "12.20.2026").
    for (const m of s.matchAll(new RegExp(p.re.source, p.re.flags.replace("g", "") + "g"))) {
      const { y, mo, d } = p.get(m);
      if (Number.isNaN(y) || mo < 0 || mo > 11 || d < 1 || d > 31) continue;
      if (!best || m.index < best.index) best = { index: m.index, end: m.index + m[0].length, y, mo, d };
      break;
    }
  }
  if (!best) return null;
  let year = best.y;
  if (year == null) {
    // No year written: take the next occurrence on or after the email was sent (allowing a little slack).
    year = reference.getFullYear();
    if (new Date(year, best.mo, best.d) < new Date(reference.getTime() - 45 * 86400000)) year += 1;
  }
  const date = new Date(year, best.mo, best.d);
  const after = s.slice(best.end, best.end + 20);
  const t = after.match(TIME_RE);
  if (t) {
    let h, min;
    if (t[3]) { h = (+t[1] % 12) + (t[3].toLowerCase() === "p" ? 12 : 0); min = +(t[2] || 0); }
    else { h = +t[4]; min = +t[5]; }
    date.setHours(h, min, 0, 0);
    return { date, hasTime: true };
  }
  return { date, hasTime: false };
}

/** The first date within ~160 characters after one of the keywords, not before `notBefore`. */
export function dateAfter(text, keywords, notBefore, reference) {
  const lower = text.toLowerCase();
  for (const kw of keywords) {
    let from = 0;
    for (;;) {
      const i = lower.indexOf(kw, from);
      if (i < 0) break;
      const found = findDate(text.slice(i, i + 160), reference);
      if (found && found.date >= notBefore) return found;
      from = i + kw.length;
    }
  }
  return null;
}

/** Any date in the text that falls after the email arrived: a reasonable guess when no "due" wording is found. */
export function upcomingDate(text, reference) {
  for (let i = 0; i < text.length; ) {
    const found = findDate(text.slice(i, i + 400), reference);
    if (!found) { i += 300; continue; }
    if (found.date >= new Date(reference.getTime() + 86400000) && found.date <= new Date(reference.getTime() + 75 * 86400000)) return found;
    // Skip past this date and keep looking.
    const at = text.slice(i).search(/\d/);
    i += Math.max(1, at + 1);
    while (i < text.length && /\d/.test(text[i])) i++;
  }
  return null;
}

export function displayName(from) {
  const lt = from.indexOf("<");
  if (lt > 0) return from.slice(0, lt).replace(/["\s]+$|^["\s]+/g, "");
  return from.split("@")[0] || from;
}

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Returns { kind: "bill"|"appointment", name, category, amount, date, time?, autopay, subject, from, emailId }
 * or null when the email doesn't look like a bill or appointment.
 */
export function parseEmail(email) {
  const received = email.received instanceof Date ? email.received : new Date(email.received || Date.now());
  const text = `${email.subject || ""}\n${email.text || ""}`.slice(0, 8000);
  const sender = displayName(email.from || "");
  // The sender's name often says what the bill is ("Lakeside Power"), so include it when matching words.
  const lower = `${sender}\n${text}`.toLowerCase();
  const base = { emailId: email.id, subject: email.subject || "", from: email.from || "" };
  if (looksLikeAd(lower, { promoFolder: email.promo })) return null;

  // Insurance and other bills mention "appointment" sometimes (e.g. an inspection); bill wording wins.
  const billWords = STRONG_BILL.filter((w) => lower.includes(w)).length + (/\b(insurance|policy|premium|coverage)\b/.test(lower) ? 1 : 0);
  if (APPOINTMENT_WORDS.some((w) => lower.includes(w)) && billWords < 2) {
    const found = dateAfter(text, APPOINTMENT_WORDS, new Date(received.getTime() - 86400000), received);
    if (!found) return null;
    // "Appointment reminder" says nothing; the sender ("BrightSmile Dental") is more useful then.
    const generic = (email.subject || "").toLowerCase().replace(/\b(re|fwd?|your|upcoming|appointment|reminder|confirmation|confirmed|visit|of|for|is|scheduled)\b|[^a-z]/g, "");
    const name = generic.length < 3 && sender ? sender : tidy(email.subject, sender);
    return { ...base, kind: "appointment", name, category: categoryFor(lower),
      amount: amountIn(text, { loose: true }), date: ymd(found.date), startsAt: found.hasTime ? found.date.toISOString() : null, autopay: false };
  }

  if (DONE_WORDS.some((w) => lower.includes(w))) return null;
  const amount = amountIn(text);
  if (amount == null || amount < 1) return null;
  const due = dateAfter(text, DUE_WORDS, new Date(received.getTime() - 5 * 86400000), received);
  const billLike = due || STRONG_BILL.some((w) => lower.includes(w)) || ["statement", "invoice", "bill"].some((w) => lower.includes(w));
  if (!billLike) return null;
  // No "due" wording near a date: take the next date mentioned in the email as a guess, for the user to confirm.
  const guess = due ? null : upcomingDate(text, received);
  const when = due || guess;
  return { ...base, kind: "bill", name: sender || tidy(email.subject, "Bill"), category: categoryFor(lower), amount,
    date: when ? ymd(when.date) : null, dateGuessed: !!guess, autopay: AUTOPAY_WORDS.some((w) => lower.includes(w)) };
}

function tidy(s, fallback) {
  const t = (s || "").trim();
  return t ? t.slice(0, 60) : fallback;
}

/** Turns an HTML email body into readable text. */
export function htmlToText(html) {
  return String(html)
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#36;/g, "$").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n");
}

// ---- Paper bills (scanned or photographed) ----

const NUMBER_AFTER_LABEL = (label) => new RegExp(escapeRe(label) + "[^\\d\\n$]{0,30}\\$?\\s?((?:\\d{1,3}(?:,\\d{3})+|\\d+)\\.\\d{2})", "i");
const DOC_LABELS = ["total amount due", "amount due", "total due", "balance due", "please pay", "pay this amount", "minimum payment due",
  "new balance", "statement balance", "current balance", "amount enclosed", "payment amount", "premium due", "total charges"];
const NAME_SKIP = /^(page|account|statement|invoice|bill|date|amount|total|customer|service|please|pay|due|to:|from:|return|remit|www\.|http)/i;

/**
 * Reads the text of a paper bill. Unlike emails, receipts wording ("thank you for your payment") is common on
 * statements, so it isn't used to reject. Returns { name, amount, date, category, autopay, dateGuessed }.
 */
export function parseDocument(text, fileName = "", reference = new Date()) {
  const clean = text.replace(/[ \t]+/g, " ");
  const lower = clean.toLowerCase();
  // Strongest wording first; scanned text often loses the "$" ("Amount Due 123.45").
  let amount = null;
  for (const label of DOC_LABELS) { const m = clean.match(NUMBER_AFTER_LABEL(label)); if (m) { amount = toNum(m[1]); break; } }
  if (amount == null) amount = amountIn(clean) ?? amountIn(clean, { loose: true });
  const due = dateAfter(clean, DUE_WORDS, new Date(reference.getTime() - 90 * 86400000), reference);
  const guess = due ? null : upcomingDate(clean, reference);
  const when = due || guess;
  // The company name is usually one of the first lines of the page.
  const firstLines = clean.split(/\n/).map((l) => l.trim()).filter((l) => /[a-z]{3}/i.test(l) && l.length <= 40 && !NAME_SKIP.test(l) && !/\d{3,}/.test(l));
  const name = (firstLines[0] || fileName.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ")).slice(0, 60);
  return { name, amount, date: when ? ymd(when.date) : null, category: categoryFor(lower),
    autopay: AUTOPAY_WORDS.some((w) => lower.includes(w)), dateGuessed: !due };
}
