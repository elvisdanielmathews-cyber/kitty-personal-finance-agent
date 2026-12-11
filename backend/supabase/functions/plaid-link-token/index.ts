// Creates a Plaid Link token so the iPhone app can open Plaid's bank sign-in screen.
import { cors, json, userFrom } from "../_shared/auth.ts";
import { plaid } from "../_shared/plaid.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const user = await userFrom(req);
  if (!user) return json({ error: "Not signed in" }, 401);
  try {
    const res = await plaid<{ link_token: string; expiration: string }>("/link/token/create", {
      user: { client_user_id: user.id },
      client_name: "Kitty",
      products: ["transactions"],
      additional_consented_products: ["liabilities"],
      country_codes: ["US"],
      language: "en",
      ...(Deno.env.get("PLAID_REDIRECT_URI") ? { redirect_uri: Deno.env.get("PLAID_REDIRECT_URI") } : {}),
    });
    return json({ link_token: res.link_token, expiration: res.expiration });
  } catch (e) {
    return json({ error: String(e) }, 502);
  }
});
