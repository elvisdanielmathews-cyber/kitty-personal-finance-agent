// Shared by the API functions: is the caller signed in to Kitty? (Files starting with _ aren't routes on Vercel.)
const DEFAULT_URL = "https://sgsyyopppcteovprydpl.supabase.co";
const DEFAULT_KEY = "sb_publishable_y2rWO9WKG92Exi2CtBFWpA_JOWtWVXL";

export async function signedIn(req) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_KEY;
  const token = (req.headers.authorization || "").replace(/^Bearer /i, "");
  if (!token) return false;
  const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  return r.ok;
}

export const CATEGORIES = ["Insurance", "Housing", "Tax", "Utilities", "Credit cards", "Auto", "Installments", "Subscriptions", "Other"];
export const MODEL = process.env.KITTY_CLAUDE_MODEL || "claude-opus-5-5";
