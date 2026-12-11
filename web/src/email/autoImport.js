// Adds the bills Kitty is sure about straight away and keeps the unclear ones for review.
import { syncAccounts, scan, dismiss, dismissed } from "./accounts.js";
import { money } from "../util.js";
import { confident, duplicate } from "./match.js";

export { confident, duplicate };

const AUTO = "kitty.autoAdd";
const PENDING = "kitty.pendingEmails";
const LAST_SCAN = "kitty.lastEmailScan";
const HOURS_BETWEEN_CHECKS = 12;

export const autoAddOn = () => localStorage.getItem(AUTO) !== "off";
export const setAutoAdd = (on) => localStorage.setItem(AUTO, on ? "on" : "off");

const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
// Items saved by an older, less careful version of the email reader are thrown away once.
const READER_VERSION = "2";
if (typeof localStorage !== "undefined" && localStorage.getItem("kitty.readerVersion") !== READER_VERSION) {
  localStorage.removeItem(PENDING); localStorage.removeItem(LAST_SCAN); localStorage.setItem("kitty.readerVersion", READER_VERSION);
}
export const loadPending = () => read(PENDING, []);
export const savePending = (items) => localStorage.setItem(PENDING, JSON.stringify(items.slice(0, 200)));

/** Adds the given items and returns what was saved, so it can be undone. */
export async function addItems(fin, items) {
  const added = { bills: [], appointments: [], emailIds: [] };
  for (const i of items) {
    if (i.kind === "bill") {
      const b = await fin.addBill({ name: i.name, category: i.category, amount: i.amount ?? 0, due_date: i.date, autopay: i.autopay, remind: !i.autopay,
        source: "email", source_detail: (i.from || "").slice(0, 200), external_id: i.emailId });
      if (b) added.bills.push(b.id);
    } else {
      const a = await fin.addAppointment({ title: i.name, starts_at: i.startsAt || new Date(i.date + "T09:00").toISOString(), note: i.amount ? `About ${money(i.amount)}` : null,
        source: "email", external_id: i.emailId });
      if (a) added.appointments.push(a.id);
    }
    added.emailIds.push(i.emailId);
  }
  dismiss(added.emailIds);
  return added;
}

/** Removes what one auto-add put in. The emails stay dismissed so they don't come back. */
export async function undoItems(fin, added) {
  for (const id of added.bills) await fin.deleteBill(id);
  for (const id of added.appointments) await fin.deleteAppointment(id);
}

/**
 * Splits scan results: duplicates are dropped, confident ones are added (when auto-add is on),
 * the rest are returned for review. Returns { added, review }.
 */
export async function sortAndAdd(fin, items, { auto = autoAddOn() } = {}) {
  const bills = [...fin.data.bills], appointments = [...fin.data.appointments];
  const sure = [], review = [], dupes = [];
  for (const i of items) {
    if (duplicate(i, bills, appointments)) { dupes.push(i.emailId); continue; }
    if (auto && confident(i)) {
      sure.push(i);
      // Count it as present so a second email about the same bill is treated as a duplicate.
      if (i.kind === "bill") bills.push({ name: i.name, due_date: i.date, amount: i.amount });
      else appointments.push({ title: i.name, starts_at: i.date });
    } else review.push(i);
  }
  dismiss(dupes);
  const added = await addItems(fin, sure);
  return { added, review, count: sure.length };
}

export const scannedRecently = () => Date.now() - (read(LAST_SCAN, 0) || 0) < HOURS_BETWEEN_CHECKS * 3600e3;
export const markScanned = () => localStorage.setItem(LAST_SCAN, JSON.stringify(Date.now()));

/**
 * Background check when Kitty opens: reads Outlook accounts that are still signed in (no pop-ups),
 * adds the sure things and keeps the rest for review. Gmail and IMAP need a pop-up or password, so they wait for "Find bills".
 */
export async function backgroundCheck(fin, days = 30) {
  // Always sync the mailbox list, so it's saved to the account even on days nothing is scanned.
  const all = await syncAccounts();
  if (!autoAddOn() || scannedRecently()) return null;
  const accounts = all.filter((a) => a.provider === "microsoft");
  if (!accounts.length) return null;
  markScanned();
  const skip = new Set([...dismissed(), ...loadPending().map((i) => i.emailId),
    ...fin.data.bills.map((b) => b.external_id).filter(Boolean), ...fin.data.appointments.map((a) => a.external_id).filter(Boolean)]);
  const items = [];
  for (const a of accounts) {
    try { items.push(...(await scan(a, { days, skip, silent: true }))); } catch { /* signed out; the manual scan will ask */ }
  }
  if (!items.length) return null;
  const result = await sortAndAdd(fin, items, { auto: true });
  if (result.review.length) savePending([...result.review, ...loadPending()]);
  return result;
}
