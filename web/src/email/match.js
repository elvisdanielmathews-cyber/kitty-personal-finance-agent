// Rules for which found emails can be added without asking. Kept free of browser code so tests can load it.
import { daysFromToday } from "../util.js";

/** Sure enough to add without asking: a bill with an amount and a due date that hasn't long passed, or a dated appointment. */
export function confident(i) {
  if (!i.date) return false;
  if (i.kind === "appointment") return daysFromToday(i.date) >= 0;
  // An old due date in an old email was most likely paid already, so the user decides.
  // A date Kitty only guessed at (no "due" wording near it) is shown for the user to confirm.
  return i.amount != null && !i.dateGuessed && daysFromToday(i.date) >= -3;
}

const key = (name) => (name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** True when the same bill or appointment is already in Kitty (a reminder and a statement for one bill, say). */
export function duplicate(i, bills, appointments) {
  if (i.kind === "appointment") {
    return appointments.some((a) => key(a.title) === key(i.name) && (a.starts_at || "").slice(0, 10) === i.date);
  }
  return bills.some((b) => key(b.name) === key(i.name) &&
    (b.due_date === i.date || (Math.abs(daysFromToday(b.due_date) - daysFromToday(i.date)) <= 3 && Math.abs((b.amount || 0) - (i.amount || 0)) < 0.01)));
}
