# Kitty (iOS)

Personal finance app (Xcode project and target are still named FinanceHelper).

SwiftUI app, iOS 17+. Tabs: Home (bills due next 30 days, appointments), Bills (filter by category, mark paid, reminders), Cards, Insights. Tap the envelope on Home to connect Gmail and import bills and appointments from your inbox.

## 1. Open it in Xcode (Mac)
1. Install Xcode from the Mac App Store and open it once.
2. Install XcodeGen: `brew install xcodegen` (Homebrew: https://brew.sh).
3. In Terminal, `cd` into this folder and run `xcodegen`. This creates `FinanceHelper.xcodeproj` and downloads Google Sign-In.
4. Open `FinanceHelper.xcodeproj`, pick an iPhone simulator, press Run (⌘R). Sample data shows until you connect email.

## 2. Turn on Gmail sign-in and import (one time, about 10 minutes)
Google needs to know about your app before it will let it read Gmail.
1. Go to https://console.cloud.google.com, create a project (e.g. "Finance Helper").
2. APIs & Services > Library > search "Gmail API" > Enable.
3. Google Auth Platform (OAuth consent screen) > Get started. App name "Finance Helper", audience **External**, your email as support and contact.
4. Audience > Test users > add your own Gmail address. Leave the app in **Testing**: it's only for you, so it doesn't need Google's review.
5. Data access > Add scope `https://www.googleapis.com/auth/gmail.readonly`.
6. Clients > Create client > Application type **iOS**, bundle ID `com.elvis.financehelper` (or whatever you set in project.yml).
7. Copy the client ID (looks like `1234-abcd.apps.googleusercontent.com`). In `project.yml`, replace both `PASTE_YOUR_ID` values with the part before `.apps.googleusercontent.com`. Run `xcodegen` again.
8. Run the app, tap the envelope on Home, Connect Gmail, then Scan inbox. Google will warn the app is unverified; that's expected for a personal app. Tap Continue.

Note: while the Google app is in Testing, Google signs you out every 7 days, so you'll reconnect weekly. Publishing it for personal use removes that but requires Google's review of the Gmail scope.

## 3. Add Outlook / Hotmail (optional, one time)
Microsoft no longer lets apps use your password, so Kitty signs in through Microsoft's own page.
1. Go to https://entra.microsoft.com > App registrations > New registration. Name "Kitty". Supported account types: **Accounts in any organizational directory and personal Microsoft accounts**.
2. Authentication > Add a platform > **iOS / macOS**, bundle ID `com.elvis.financehelper`. This creates the redirect URI `msauth.com.elvis.financehelper://auth`.
3. API permissions > Add > Microsoft Graph > Delegated: `Mail.Read`, `User.Read`, `offline_access`.
4. Copy the **Application (client) ID** into `MS_CLIENT_ID` in project.yml and run `xcodegen` again.

## 4. Yahoo, iCloud, AOL and other email
No setup in the app. In Kitty: Settings (gear) > Add email account, pick the provider, and enter an **app password** (not your normal password):
- Yahoo / AOL: Account Security > Generate app password.
- iCloud: account.apple.com > Sign-In and Security > App-Specific Passwords.
- Other: your provider's IMAP server (port 993) and an app password if they offer one.

## 5. Install on your own iPhone (free, no developer account)
1. Plug the iPhone into the Mac with a cable and tap **Trust** on the phone.
2. On the iPhone: Settings > Privacy & Security > **Developer Mode** > On, then restart when asked.
3. In Xcode: Settings > Accounts > + > Apple ID, and sign in.
4. Select the FinanceHelper target > Signing & Capabilities > Team: your name (Personal Team).
5. Pick your iPhone at the top of Xcode and press Run.
6. First launch only: on the iPhone, Settings > General > VPN & Device Management > your Apple ID > Trust.
With a free Apple ID the app stops opening after 7 days; just press Run again. A paid developer account removes this and enables TestFlight.

## How email import works
- Works with Gmail (Google sign-in), Outlook/Hotmail (Microsoft sign-in) and any IMAP mailbox with an app password (Yahoo, iCloud, AOL, others). Scan reads all of them at once.
- Read-only access. The app can't send, change or delete mail.
- Searches the last 30/90/365 days for bills, statements, premiums, HOA, tax, installments, subscriptions and appointments (promotions and social tabs are skipped).
- Pulls the sender, amount, due date, category and whether it's on autopay, all on the phone. Nothing is sent to any server.
- You review each item, edit anything wrong, and choose what to add. Emails you've seen aren't offered again.

## Next steps
- Send emails the rules can't read to Claude for extraction (through a small backend, so no API key sits on the phone).
- Plaid for bank, card, mortgage and car loan balances.
- Face ID lock and encrypted storage.
