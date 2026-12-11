// Swaps the one-time public token from Plaid Link for a long-lived access token,
// stores it encrypted in Vault, then runs a first sync.
import { admin, cors, json, userFrom } from "../_shared/auth.ts";
import { plaid } from "../_shared/plaid.ts";
import { syncItem } from "../plaid-sync/sync.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const user = await userFrom(req);
  if (!user) return json({ error: "Not signed in" }, 401);
  const { public_token, institution_name } = await req.json().catch(() => ({}));
  if (typeof public_token !== "string") return json({ error: "public_token is required" }, 400);
  try {
    const ex = await plaid<{ access_token: string; item_id: string }>("/item/public_token/exchange", { public_token });
    const { data: itemId, error } = await admin.rpc("store_plaid_item", {
      p_user: user.id, p_item_id: ex.item_id, p_token: ex.access_token,
      p_institution: typeof institution_name === "string" ? institution_name.slice(0, 120) : null,
    });
    if (error) throw error;
    const summary = await syncItem(user.id, itemId as string);
    return json({ item: itemId, ...summary });
  } catch (e) {
    return json({ error: String(e) }, 502);
  }
});
