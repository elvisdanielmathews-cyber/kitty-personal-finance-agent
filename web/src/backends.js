// Two places Kitty can keep data: this browser (sample mode) or the user's Supabase account.
// Both expose the same functions so the screens don't care which one is in use.
import { sampleData } from "./sampleData.js";
import { supabase } from "./supabase.js";
import { today, ymd, uid, addDays } from "./util.js";

const KEY = "kitty.sample.v1";

export const localBackend = {
  kind: "sample",
  async load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved?.bills) return saved;
    } catch { /* fall through to fresh sample data */ }
    const fresh = sampleData();
    localStorage.setItem(KEY, JSON.stringify(fresh));
    return fresh;
  },
  save(data) { localStorage.setItem(KEY, JSON.stringify(data)); },
  reset() { localStorage.removeItem(KEY); },
  // Mutations in sample mode just edit the in-memory copy; the store saves it.
  async insertBill(b) { return { ...b, id: uid() }; },
  async updateBill() {},
  async deleteBill() {},
  async insertAppointment(a) { return { ...a, id: uid() }; },
  async deleteAppointment() {},
  async setBudget() {},
  async setReminderDays() {},
};

const BILL_FIELDS = ["name", "category", "amount", "due_date", "autopay", "paid_at", "remind", "source", "source_detail", "external_id"];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const must = ({ data, error }) => { if (error) throw error; return data; };

export const supabaseBackend = {
  kind: "account",
  async load() {
    const monthStart = ymd(new Date(today().getFullYear(), today().getMonth(), 1));
    const [bills, appts, accounts, txns, budgets, profile] = await Promise.all([
      supabase.from("bills").select("*").order("due_date"),
      supabase.from("appointments").select("*").gte("starts_at", addDays(today(), -1).toISOString()).order("starts_at"),
      supabase.from("accounts").select("*").eq("type", "credit"),
      supabase.from("transactions").select("account_id, amount, category, date").gte("date", monthStart),
      supabase.from("budgets").select("*"),
      supabase.from("profiles").select("reminder_days").maybeSingle(),
    ]).then((rs) => rs.map(must));

    const out = txns.filter((t) => t.amount > 0);
    const cards = accounts.map((a) => ({
      id: a.id, name: a.name, mask: a.mask, limit: +a.credit_limit || 0, balance: +a.current_balance || 0,
      statement: +a.statement_balance || 0, minimum: +a.minimum_payment || 0, due_date: a.next_payment_due, apr: +a.apr || 0,
      spent_month: out.filter((t) => t.account_id === a.id).reduce((s, t) => s + +t.amount, 0),
    }));
    const byCat = new Map(budgets.map((b) => [b.category, { name: b.category, spent: 0, budget: +b.monthly_limit }]));
    for (const t of out) {
      const name = t.category || "Other";
      if (!byCat.has(name)) byCat.set(name, { name, spent: 0, budget: 0 });
      byCat.get(name).spent += +t.amount;
    }
    return {
      bills: bills.map((b) => ({ ...b, amount: +b.amount })),
      appointments: appts.map((a) => ({ ...a, expected_cost: a.expected_cost == null ? null : +a.expected_cost })),
      cards,
      spending: [...byCat.values()].sort((a, b) => b.spent - a.spent),
      reminderDays: profile?.reminder_days ?? 3,
    };
  },
  save() {},
  reset() {},
  async insertBill(b) {
    const row = pick(b, BILL_FIELDS);
    const q = row.external_id
      ? supabase.from("bills").upsert(row, { onConflict: "user_id,external_id" }) // re-importing the same email updates it
      : supabase.from("bills").insert(row);
    return must(await q.select().single());
  },
  async updateBill(id, patch) { must(await supabase.from("bills").update(pick(patch, BILL_FIELDS)).eq("id", id)); },
  async deleteBill(id) { must(await supabase.from("bills").delete().eq("id", id)); },
  async insertAppointment(a) {
    return must(await supabase.from("appointments")
      .insert(pick(a, ["title", "starts_at", "note", "expected_cost", "source", "external_id"])).select().single());
  },
  async deleteAppointment(id) { must(await supabase.from("appointments").delete().eq("id", id)); },
  async setBudget(category, limit) {
    must(await supabase.from("budgets").upsert({ category, monthly_limit: limit }, { onConflict: "user_id,category" }));
  },
  async setReminderDays(days) {
    const { data } = await supabase.auth.getUser();
    must(await supabase.from("profiles").update({ reminder_days: days }).eq("id", data.user.id));
  },
};
