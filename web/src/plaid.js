// Link a bank with Plaid, using the Supabase functions in backend/supabase/functions.
import { supabase } from "./supabase.js";

function loadPlaid() {
  if (window.Plaid) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";
    s.onload = resolve;
    s.onerror = () => reject(new Error("Couldn't load Plaid."));
    document.head.appendChild(s);
  });
}

export async function linkBank() {
  const { data, error } = await supabase.functions.invoke("plaid-link-token");
  if (error) throw new Error("Bank linking isn't set up yet on the server (Plaid keys).");
  await loadPlaid();
  return new Promise((resolve, reject) => {
    const handler = window.Plaid.create({
      token: data.link_token,
      onSuccess: async (public_token, meta) => {
        const r = await supabase.functions.invoke("plaid-exchange", { body: { public_token, institution_name: meta.institution?.name } });
        if (r.error) reject(r.error); else resolve(meta.institution?.name || "your bank");
      },
      onExit: (err) => (err ? reject(new Error(err.display_message || err.error_message)) : resolve(null)),
    });
    handler.open();
  });
}

export async function syncBanks() {
  const { error } = await supabase.functions.invoke("plaid-sync");
  if (error) throw error;
}
