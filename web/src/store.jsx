import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { localBackend, supabaseBackend } from "./backends.js";
import { daysFromToday, sum, money, money0, fmtDay } from "./util.js";

const Ctx = createContext(null);
export const useFinance = () => useContext(Ctx);

/** Holds the user's data and the derived numbers every screen uses. mode: "sample" | "account". */
export function FinanceProvider({ mode, children }) {
  const backend = mode === "account" ? supabaseBackend : localBackend;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    try { setError(null); setData(await backend.load()); }
    catch (e) { setError(e.message || String(e)); }
  }, [backend]);
  useEffect(() => { reload(); }, [reload]);

  // Apply a change locally right away, then persist it.
  const change = useCallback(async (fn, persist) => {
    let next;
    setData((d) => { next = fn(d); backend.save(next); return next; });
    try { if (persist) await persist(); }
    catch (e) { setError(e.message || String(e)); reload(); }
  }, [backend, reload]);

  const actions = useMemo(() => ({
    reload,
    async addBill(b) {
      try {
        const saved = await backend.insertBill({ source: "manual", paid_at: null, remind: !b.autopay, ...b });
        change((d) => ({ ...d, bills: [...d.bills.filter((x) => !(saved.external_id && x.external_id === saved.external_id)), saved] }));
        return saved;
      } catch (e) { setError(e.message); return null; }
    },
    updateBill(id, patch) {
      return change((d) => ({ ...d, bills: d.bills.map((b) => (b.id === id ? { ...b, ...patch } : b)) }), () => backend.updateBill(id, patch));
    },
    deleteBill(id) {
      return change((d) => ({ ...d, bills: d.bills.filter((b) => b.id !== id) }), () => backend.deleteBill(id));
    },
    markPaid(id, paid = true) {
      return actions.updateBill(id, { paid_at: paid ? new Date().toISOString() : null });
    },
    async addAppointment(a) {
      try {
        const saved = await backend.insertAppointment({ source: "manual", ...a });
        change((d) => ({ ...d, appointments: [...d.appointments, saved] }));
        return saved;
      } catch (e) { setError(e.message); return null; }
    },
    deleteAppointment(id) {
      return change((d) => ({ ...d, appointments: d.appointments.filter((a) => a.id !== id) }), () => backend.deleteAppointment(id));
    },
    setBudget(name, limit) {
      return change((d) => {
        const has = d.spending.some((s) => s.name === name);
        const spending = has ? d.spending.map((s) => (s.name === name ? { ...s, budget: limit } : s)) : [...d.spending, { name, spent: 0, budget: limit }];
        return { ...d, spending };
      }, () => backend.setBudget(name, limit));
    },
    setReminderDays(n) {
      return change((d) => ({ ...d, reminderDays: n }), () => backend.setReminderDays(n));
    },
    resetSample() { localBackend.reset(); reload(); },
    clearError() { setError(null); },
  }), [backend, change, reload]);

  const value = useMemo(() => (data ? { mode, data, error, ...derive(data), ...actions } : { mode, data: null, error, ...actions }), [mode, data, error, actions]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function derive(data) {
  const byDue = (a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0);
  const openBills = data.bills.filter((b) => !b.paid_at).sort(byDue);
  const overdue = openBills.filter((b) => daysFromToday(b.due_date) < 0);
  const dueWithin = (n) => openBills.filter((b) => { const k = daysFromToday(b.due_date); return k >= 0 && k <= n; });
  const appointments = [...data.appointments].filter((a) => new Date(a.starts_at) > new Date(Date.now() - 3 * 3600e3))
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
  const totalCardBalance = sum(data.cards, (c) => c.balance);
  const totalCardLimit = sum(data.cards, (c) => c.limit);
  const totalSpent = sum(data.spending, (s) => s.spent);
  const totalBudget = sum(data.spending, (s) => s.budget);
  return { openBills, overdue, dueWithin, appointments, totalCardBalance, totalCardLimit, totalSpent, totalBudget,
    advice: advice({ data, openBills, overdue }) };
}

/** Rule-based suggestions. Same rules as the iPhone app. */
function advice({ data, openBills, overdue }) {
  const out = [];
  for (const b of overdue) {
    const n = -daysFromToday(b.due_date);
    out.push({ title: `Pay ${b.name.toLowerCase()} today`, detail: `It is ${n} day${n === 1 ? "" : "s"} past due; late fees usually follow a short grace period.`, urgent: true });
  }
  const worst = [...data.cards].filter((c) => c.limit > 0).sort((a, b) => b.balance / b.limit - a.balance / a.limit)[0];
  if (worst && worst.balance / worst.limit > 0.3) {
    const extra = Math.ceil(worst.balance - worst.limit * 0.3);
    out.push({ title: `Put ${money0(extra)} extra toward the ${worst.name.toLowerCase()}`,
      detail: `It is at ${Math.round((worst.balance / worst.limit) * 100)}% of its limit at ${worst.apr}% APR. Under 30% helps your credit score.` });
  }
  for (const s of data.spending) {
    if (s.budget > 0 && s.spent > s.budget) out.push({ title: `${s.name} is ${money0(s.spent - s.budget)} over budget`, detail: "Hold it flat for the rest of the month to stay inside your total budget." });
  }
  const subs = openBills.filter((b) => b.category === "Subscriptions");
  if (subs.length) {
    const top = [...subs].sort((a, b) => b.amount - a.amount)[0];
    out.push({ title: `Subscriptions cost ${money(sum(subs, (b) => b.amount))} a month`, detail: `${top.name} is the largest at ${money(top.amount)}. Cancel anything you no longer use.` });
  }
  const taxes = openBills.filter((b) => b.category === "Tax");
  if (taxes.length) {
    out.push({ title: `Set aside ${money0(sum(taxes, (b) => b.amount))} for taxes`, detail: taxes.map((t) => `${t.name} due ${fmtDay(t.due_date)}`).join("; ") + "." });
  }
  return out;
}
