# Kitty

A personal finance app (iPhone and web) with an AI helper. Kitty gathers bills, card balances, appointments and spending from your email and bank accounts, shows what's due, reminds you before due dates, and suggests what to focus on.

| Folder | What's in it |
| --- | --- |
| `ios/` | SwiftUI app (iOS 17+). Gmail import, Face ID lock, Kitty mascot. See `ios/README.md`. |
| `web/` | Website (React + Vite), hosted on Vercel. Same features and backend as the app. See `web/README.md`. |
| `backend/` | Supabase project: database schema with per-user security, and Plaid server functions. See `backend/README.md`. |
| `prototype/` | The first HTML dashboard mock-up with sample data. |

## Security model
- Each user can only read and write their own rows (Postgres row level security).
- Bank access tokens are stored encrypted in Supabase Vault and only server functions can read them. The Plaid secret never ships in the app.
- Gmail is read on the phone with read-only access; email contents are not stored on the server, only the bills you choose to add.
- No passwords are stored: sign-in is via Google (Apple to follow), and the app is locked with Face ID.
