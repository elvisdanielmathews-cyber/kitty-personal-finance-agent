# Kitty (iOS)

Personal finance app (Xcode project and target are still named FinanceHelper).

SwiftUI app, iOS 17+. Tabs: Home (bills due next 30 days, appointments), Bills (filter by category, mark paid, reminders), Cards, Insights. Tap the envelope on Home to connect Gmail and import bills and appointments from your inbox.

## 1. Open it in Xcode (Mac)
1. Install Xcode from the Mac App Store and open it once.
2. Install XcodeGen: `brew install xcodegen` (Homebrew: https://brew.sh).
3. In Terminal, `cd` into this folder and run `xcodegen`. This creates `FinanceHelper.xcodeproj` and downloads Google Sign-In.
4. Open `FinanceHelper.xcodeproj`, pick an iPhone simulator, press Run (⌘R). Sample data shows until you connect email.

## 2. Turn on Gmail import (one time, about 10 minutes)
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

## How email import works
- Read-only Gmail scope. The app can't send, change or delete mail.
- Searches the last 30/90/365 days for bills, statements, premiums, HOA, tax, installments, subscriptions and appointments (promotions and social tabs are skipped).
- Pulls the sender, amount, due date, category and whether it's on autopay, all on the phone. Nothing is sent to any server.
- You review each item, edit anything wrong, and choose what to add. Emails you've seen aren't offered again.

## Next steps
- Send emails the rules can't read to Claude for extraction (through a small backend, so no API key sits on the phone).
- Plaid for bank, card, mortgage and car loan balances.
- Face ID lock and encrypted storage.
