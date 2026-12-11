# Kitty backend (Supabase)

## What it does
- **Accounts:** Supabase Auth (Google now, Sign in with Apple before App Store release).
- **Data:** `bills`, `appointments`, `accounts`, `transactions`, `budgets`, `profiles`, all protected by row level security so each user sees only their own rows.
- **Banks (Plaid):** three Edge Functions.
  - `plaid-link-token` creates a Link token so the app can open Plaid's bank sign-in.
  - `plaid-exchange` swaps Link's one-time token for an access token, stores it encrypted in Vault, and runs a first sync.
  - `plaid-sync` refreshes balances, transactions (incremental), and card/mortgage/loan due dates, which become bills.

## Set up
1. Create a project at https://supabase.com (free tier is fine).
2. Install the CLI: `brew install supabase/tap/supabase`, then in `backend/`: `supabase login` and `supabase link --project-ref <your project ref>`.
3. Create the tables: `supabase db push`.
4. Plaid: sign up at https://dashboard.plaid.com (Sandbox is free), then set secrets:
   `supabase secrets set PLAID_CLIENT_ID=... PLAID_SECRET=... PLAID_ENV=sandbox`
5. Deploy functions: `supabase functions deploy plaid-link-token plaid-exchange plaid-sync`.
6. Auth: Authentication > Providers > enable Google, using a **Web** OAuth client from Google Cloud plus your iOS client ID under "Authorized Client IDs".

Never put the `service_role` key or Plaid secret in the iOS app or in git.
