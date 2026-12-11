import { createClient } from "@supabase/supabase-js";
import { config, hasSupabase } from "./config.js";

// Read before Supabase tidies the address bar: a "reset password" email link lands with type=recovery.
export const openedFromPasswordReset = typeof window !== "undefined" && /type=recovery/.test(window.location.hash + window.location.search);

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

const home = () => window.location.origin + window.location.pathname;

/** Returns true when the account still needs its email confirmed before it can be used. */
export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: home() } });
  if (error) throw error;
  // Supabase hides whether an address is already registered; an existing account comes back with no identities.
  if (data.user && data.user.identities?.length === 0) throw new Error("An account with that email already exists. Log in instead.");
  return !data.session;
}

export async function logIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/confirm/i.test(error.message)) throw new Error("Please confirm your email first. The link is in the email from Supabase (check Junk).");
    if (/invalid/i.test(error.message)) throw new Error("That email and password don't match.");
    throw error;
  }
}

export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: home() });
  if (error) throw error;
}

export async function setNewPassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export async function accessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
