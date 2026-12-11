# Kitty website

The same Kitty as the iPhone app, in the browser. Works on phones and computers, no App Store needed.
It uses the same Supabase database as the iPhone app, so bills added in one show up in the other.

## What's in it
- **Welcome screen:** sign in with Microsoft, Google or an emailed link, or look around with sample data.
- **Home:** Kitty, one big "due in the next two weeks" number, an overdue bar, the next three bills and the next appointment.
- **Bills, Appointments, Cards, Insights:** the details (30-day chart, spending vs budget, suggestions).
- **Settings:** connect email, reminders, budgets, bank linking (Plaid), sign out.
- **Email import from any provider, read-only:**
  - Outlook, Hotmail, MSN, Live: Microsoft sign-in pop-up, `Mail.Read` only.
  - Gmail: Google sign-in pop-up, `gmail.readonly` only.
  - Yahoo, iCloud, AOL and others: IMAP with an app password, read by `api/imap.js` on the server. The password is used once and never stored.
  - Emails are parsed in the browser (`src/email/parser.js`). Kitty shows what it found and nothing is added until you confirm.
- **Reminders:** "Add bills to my calendar" downloads a calendar file with an alert per bill (works when the site is closed). Browser notifications show while the site is open.

## Put it online (Vercel, free)
1. Go to https://vercel.com/new, import the `kitty-personal-finance-agent` GitHub repo.
2. Set **Root Directory** to `web`. Vercel detects Vite. Click Deploy.
3. In the project's **Settings > Environment Variables**, add (the Supabase URL and publishable key are already in `.env.production`, so these are only needed for the server function):
   - `SUPABASE_URL` and `SUPABASE_ANON_KEY` (same values as in `.env.production`)
   - `VITE_MS_CLIENT_ID` once the Azure app is registered
   - `VITE_GOOGLE_CLIENT_ID` once the Google client is created
   Then redeploy.

## One-time setup in the other dashboards
Replace `https://YOUR-SITE.vercel.app` with the address Vercel gives you.

**Supabase** (Authentication > URL Configuration): Site URL `https://YOUR-SITE.vercel.app`, and add it under Redirect URLs. Run `backend/supabase/migrations/20261211000000_init.sql` once (SQL editor) if the tables don't exist yet.
- Sign-in with Microsoft: Authentication > Providers > Azure. Needs a client secret from the Azure app.
- Sign-in with Google: Authentication > Providers > Google, with a Web OAuth client.

**Microsoft (Azure app registration)** for reading Outlook/MSN mail:
- Supported account types: "Accounts in any organizational directory and personal Microsoft accounts".
- Authentication > Add a platform > **Single-page application**, redirect URI `https://YOUR-SITE.vercel.app/auth-popup.html` (and `http://localhost:5173/auth-popup.html` for development).
- API permissions: Microsoft Graph delegated `User.Read`, `Mail.Read`.
- For Supabase's Microsoft sign-in, also add a **Web** platform redirect `https://sgsyyopppcteovprydpl.supabase.co/auth/v1/callback` and create a client secret.

**Google Cloud** for reading Gmail:
- Enable the Gmail API. OAuth consent screen: add scope `.../auth/gmail.readonly`.
- Credentials > OAuth client ID > Web application. Authorized JavaScript origins: `https://YOUR-SITE.vercel.app`.
- While the app is in "Testing", only the Google accounts you list as test users can connect Gmail. Letting anyone connect needs Google's verification for the restricted Gmail scope, which takes a few weeks. Until then, other Gmail users can use the IMAP option with a Google app password.

## Develop
```
cd web
npm install
cp .env.example .env.local   # optional; without it the site runs on sample data
npm run dev                  # http://localhost:5173
npm test                     # email parser tests
npm run build:demo           # one-file sample-data version in dist-demo/
```
The IMAP function only runs on Vercel (or `vercel dev`).
