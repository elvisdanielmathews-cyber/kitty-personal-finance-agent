// Refreshes every bank the signed-in user has linked. The app calls this on pull-to-refresh.
import { admin, cors, json, userFrom } from "../_shared/auth.ts";
import { syncItem } from "./sync.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const user = await userFrom(req);
  if (!user) return json({ error: "Not signed in" }, 401);
  const { data: items } = await admin.from("plaid_items").select("id, institution_name").eq("user_id", user.id);
  const results = [];
  for (const it of items ?? []) {
    try {
      results.push({ institution: it.institution_name, ...(await syncItem(user.id, it.id)) });
    } catch (e) {
      results.push({ institution: it.institution_name, error: String(e) });
    }
  }
  return json({ results });
});
