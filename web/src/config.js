const env = import.meta.env;
const clean = (v) => (v && !String(v).includes("PASTE") ? String(v).trim() : "");

export const config = {
  demoOnly: env.VITE_DEMO_ONLY === "1",
  supabaseUrl: clean(env.VITE_SUPABASE_URL),
  supabaseAnonKey: clean(env.VITE_SUPABASE_ANON_KEY),
  msClientId: clean(env.VITE_MS_CLIENT_ID),
  googleClientId: clean(env.VITE_GOOGLE_CLIENT_ID),
  // Sign-in providers switched on in Supabase (Authentication > Providers), e.g. "azure,google".
  authProviders: clean(env.VITE_AUTH_PROVIDERS).split(",").map((s) => s.trim()).filter(Boolean),
};

export const hasSupabase = !config.demoOnly && !!(config.supabaseUrl && config.supabaseAnonKey);
export const hasMicrosoft = !config.demoOnly && !!config.msClientId;
export const hasGoogle = !config.demoOnly && !!config.googleClientId;
// IMAP needs the server function, which only exists on the deployed site.
export const hasImap = !config.demoOnly;
