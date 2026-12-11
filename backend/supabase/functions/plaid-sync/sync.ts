import { admin } from "../_shared/auth.ts";
import { kittyCategory, plaid, PlaidError } from "../_shared/plaid.ts";

type PlaidAccount = {
  account_id: string; name: string; official_name?: string; mask?: string; type: string; subtype?: string;
  balances: { current?: number; available?: number; limit?: number; iso_currency_code?: string };
};

/** Pulls balances, new transactions and loan/card due dates for one linked bank. */
export async function syncItem(userId: string, itemRowId: string) {
  const { data: item, error } = await admin.from("plaid_items")
    .select("id, user_id, institution_name, transactions_cursor").eq("id", itemRowId).eq("user_id", userId).single();
  if (error || !item) throw new Error("Linked bank not found");
  const { data: token } = await admin.rpc("get_plaid_token", { p_item: item.id });
  if (!token) throw new Error("Missing access token");

  // 1. Accounts and balances
  const { accounts } = await plaid<{ accounts: PlaidAccount[] }>("/accounts/get", { access_token: token });
  const rows = accounts.map((a) => ({
    user_id: userId, plaid_item_id: item.id, plaid_account_id: a.account_id,
    name: a.official_name ?? a.name, mask: a.mask, type: a.type, subtype: a.subtype,
    current_balance: a.balances.current, available_balance: a.balances.available,
    credit_limit: a.balances.limit, iso_currency: a.balances.iso_currency_code ?? "USD",
  }));
  const { data: saved } = await admin.from("accounts").upsert(rows, { onConflict: "plaid_account_id" })
    .select("id, plaid_account_id, name, subtype");
  const idFor = new Map((saved ?? []).map((r) => [r.plaid_account_id, r.id]));

  // 2. Transactions (incremental with a cursor)
  let cursor: string | undefined = item.transactions_cursor ?? undefined;
  let added = 0, removed = 0, more = true;
  while (more) {
    const page = await plaid<{
      added: any[]; modified: any[]; removed: { transaction_id: string }[]; next_cursor: string; has_more: boolean;
    }>("/transactions/sync", { access_token: token, cursor, count: 500 });
    const upserts = [...page.added, ...page.modified].map((t) => ({
      user_id: userId, account_id: idFor.get(t.account_id), plaid_transaction_id: t.transaction_id,
      date: t.authorized_date ?? t.date, name: t.name, merchant: t.merchant_name, amount: t.amount,
      category: kittyCategory(t.personal_finance_category), plaid_category: t.personal_finance_category?.detailed,
      pending: t.pending,
    }));
    if (upserts.length) await admin.from("transactions").upsert(upserts, { onConflict: "plaid_transaction_id" });
    if (page.removed.length) {
      await admin.from("transactions").delete().eq("user_id", userId)
        .in("plaid_transaction_id", page.removed.map((r) => r.transaction_id));
    }
    added += page.added.length; removed += page.removed.length;
    cursor = page.next_cursor; more = page.has_more;
  }

  // 3. Credit cards, mortgage and loans: APR, statement, minimum and due date -> bills
  let bills = 0;
  try {
    const { liabilities } = await plaid<{ liabilities: { credit?: any[]; mortgage?: any[]; student?: any[] } }>(
      "/liabilities/get", { access_token: token });
    const billRows: Record<string, unknown>[] = [];
    for (const c of liabilities.credit ?? []) {
      const id = idFor.get(c.account_id);
      const apr = (c.aprs ?? []).find((x: any) => x.apr_type === "purchase_apr")?.apr_percentage;
      if (id) {
        await admin.from("accounts").update({
          apr, statement_balance: c.last_statement_balance, minimum_payment: c.minimum_payment_amount,
          next_payment_due: c.next_payment_due_date,
        }).eq("id", id);
      }
      if (c.next_payment_due_date && c.last_statement_balance > 0) {
        const acct = accounts.find((a) => a.account_id === c.account_id);
        billRows.push({
          user_id: userId, name: `${acct?.name ?? "Credit card"}${acct?.mask ? " ••" + acct.mask : ""} statement`,
          category: "Credit cards", amount: c.last_statement_balance, due_date: c.next_payment_due_date,
          source: "plaid", source_detail: item.institution_name,
          external_id: `plaid:${c.account_id}:${c.next_payment_due_date}`,
        });
      }
    }
    for (const m of liabilities.mortgage ?? []) {
      if (!m.next_payment_due_date || !m.next_monthly_payment) continue;
      billRows.push({
        user_id: userId, name: "Mortgage", category: "Housing", amount: m.next_monthly_payment,
        due_date: m.next_payment_due_date, source: "plaid", source_detail: item.institution_name,
        external_id: `plaid:${m.account_id}:${m.next_payment_due_date}`,
      });
    }
    for (const s of liabilities.student ?? []) {
      if (!s.next_payment_due_date || !s.minimum_payment_amount) continue;
      billRows.push({
        user_id: userId, name: "Student loan", category: "Installments", amount: s.minimum_payment_amount,
        due_date: s.next_payment_due_date, source: "plaid", source_detail: item.institution_name,
        external_id: `plaid:${s.account_id}:${s.next_payment_due_date}`,
      });
    }
    if (billRows.length) {
      await admin.from("bills").upsert(billRows, { onConflict: "user_id,external_id", ignoreDuplicates: true });
      bills = billRows.length;
    }
  } catch (e) {
    // Banks without loan/card data return PRODUCTS_NOT_SUPPORTED; that's fine.
    if (!(e instanceof PlaidError) || !["PRODUCTS_NOT_SUPPORTED", "NO_LIABILITY_ACCOUNTS"].includes(e.code)) throw e;
  }

  await admin.from("plaid_items").update({ transactions_cursor: cursor, last_synced_at: new Date().toISOString() })
    .eq("id", item.id);
  return { accounts: accounts.length, transactions_added: added, transactions_removed: removed, bills };
}
