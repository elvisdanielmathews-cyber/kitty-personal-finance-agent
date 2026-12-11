export const CATEGORIES = ["Insurance", "Housing", "Tax", "Utilities", "Credit cards", "Auto", "Installments", "Subscriptions", "Other"];

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const money = (n) => usd.format(n || 0);
export const money0 = (n) => usd0.format(Math.round(n || 0));
export const sum = (xs, f = (x) => x) => xs.reduce((a, x) => a + (Number(f(x)) || 0), 0);

/** Dates are kept as "YYYY-MM-DD" strings for bills, and ISO timestamps for appointments. */
export function ymd(d) {
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export function parseYmd(s) {
  const [y, m, d] = String(s).slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function today() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export function daysFromToday(dateStr) {
  return Math.round((parseYmd(dateStr) - today()) / 86400000);
}
export function fmtDay(dateStr, opts = { month: "short", day: "numeric" }) {
  return parseYmd(dateStr).toLocaleDateString("en-US", opts);
}
export function relDue(dateStr) {
  const n = daysFromToday(dateStr);
  if (n < -1) return `${-n} days overdue`;
  if (n === -1) return "1 day overdue";
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  if (n < 7) return `Due ${fmtDay(dateStr, { weekday: "long" })}`;
  return `Due ${fmtDay(dateStr)}`;
}
export function uid() {
  return (crypto.randomUUID && crypto.randomUUID()) || Math.random().toString(36).slice(2) + Date.now().toString(36);
}
