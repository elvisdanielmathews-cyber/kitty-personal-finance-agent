import { createClient } from "@supabase/supabase-js";
import { config, hasSupabase } from "./config.js";

export const supabase = hasSupabase
  ? createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true } })
  : null;

/** Starts Supabase sign-in. provider: "google" | "azure" (Microsoft). */
export async function signInWith(provider) {
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: window.location.origin + window.location.pathname, scopes: provider === "azure" ? "email" : undefined },
  });
  if (error) throw error;
}

export async function sendMagicLink(email) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin + window.location.pathname } });
  if (error) throw error;
}

export async function accessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
