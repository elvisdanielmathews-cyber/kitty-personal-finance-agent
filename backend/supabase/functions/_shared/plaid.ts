// Minimal Plaid client: plain fetch, secrets read from Supabase function secrets.
const env = Deno.env.get("PLAID_ENV") ?? "sandbox"; // sandbox | production

export async function plaid<T = Record<string, unknown>>(path: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://${env}.plaid.com${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: Deno.env.get("PLAID_CLIENT_ID"),
      secret: Deno.env.get("PLAID_SECRET"),
      ...body,
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new PlaidError(json.error_code ?? "UNKNOWN", json.error_message ?? res.statusText);
  return json as T;
}

export class PlaidError extends Error {
  constructor(public code: string, message: string) { super(`${code}: ${message}`); }
}

/** Plaid personal finance category -> Kitty spending category. */
export function kittyCategory(pfc?: { primary?: string; detailed?: string }): string | null {
  const p = pfc?.primary ?? "", d = pfc?.detailed ?? "";
  if (d === "FOOD_AND_DRINK_GROCERIES") return "Groceries";
  if (p === "FOOD_AND_DRINK") return "Dining out";
  if (d === "TRANSPORTATION_GAS") return "Gas";
  if (p === "GENERAL_MERCHANDISE") return "Shopping";
  if (p === "ENTERTAINMENT") return "Entertainment";
  if (p === "MEDICAL") return "Health";
  if (p === "HOME_IMPROVEMENT" || p === "GENERAL_SERVICES") return "Household";
  if (p === "RENT_AND_UTILITIES") return "Utilities";
  if (p === "TRAVEL") return "Travel";
  if (p === "TRANSFER_IN" || p === "TRANSFER_OUT" || p === "INCOME" || p === "LOAN_PAYMENTS") return null;
  return "Other";
}
