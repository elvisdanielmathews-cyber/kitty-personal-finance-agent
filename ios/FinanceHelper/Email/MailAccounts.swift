import Foundation
import Observation

/// Every email account Kitty reads, whatever the provider.
struct MailAccount: Identifiable, Codable, Hashable {
    enum Kind: String, Codable { case gmail, outlook, imap }
    var kind: Kind
    var address: String
    var host: String?          // IMAP only
    var provider: String       // display name: Gmail, Outlook, Yahoo, iCloud, AOL, Other
    var id: String { kind.rawValue + ":" + address.lowercased() }
}

/// IMAP providers that still accept app passwords.
struct IMAPPreset: Identifiable, Hashable {
    let name: String; let host: String; let appPasswordHelp: String; let helpURL: String
    var id: String { name }
    static let all: [IMAPPreset] = [
        .init(name: "Yahoo", host: "imap.mail.yahoo.com",
              appPasswordHelp: "Yahoo Account Security > Generate app password",
              helpURL: "https://login.yahoo.com/account/security"),
        .init(name: "iCloud", host: "imap.mail.me.com",
              appPasswordHelp: "account.apple.com > Sign-In and Security > App-Specific Passwords",
              helpURL: "https://account.apple.com"),
        .init(name: "AOL", host: "imap.aol.com",
              appPasswordHelp: "AOL Account Security > Generate app password",
              helpURL: "https://login.aol.com/account/security"),
        .init(name: "Gmail (app password)", host: "imap.gmail.com",
              appPasswordHelp: "myaccount.google.com/apppasswords (needs 2-Step Verification)",
              helpURL: "https://myaccount.google.com/apppasswords"),
        .init(name: "Other", host: "", appPasswordHelp: "Use your provider's IMAP server and an app password if they offer one.",
              helpURL: ""),
    ]
}

@MainActor
@Observable
final class MailAccounts {
    private(set) var accounts: [MailAccount] =
        (UserDefaults.standard.data(forKey: "mailAccounts").flatMap { try? JSONDecoder().decode([MailAccount].self, from: $0) }) ?? []
    private(set) var isScanning = false
    private(set) var progress = ""
    var errorMessage: String?

    let gmail: GmailService
    private let outlook = OutlookService()

    init(gmail: GmailService) { self.gmail = gmail }

    /// The Google account signed in with Google counts as a Gmail account automatically.
    var allAccounts: [MailAccount] {
        var list = accounts.filter { $0.kind != .gmail }
        if let g = gmail.signedInEmail { list.insert(MailAccount(kind: .gmail, address: g, provider: "Gmail"), at: 0) }
        return list
    }

    private func save() { UserDefaults.standard.set(try? JSONEncoder().encode(accounts), forKey: "mailAccounts") }

    func addGmail() async { await gmail.signIn(); errorMessage = gmail.errorMessage; gmail.errorMessage = nil }

    func addOutlook() async {
        do {
            let address = try await outlook.signIn()
            add(MailAccount(kind: .outlook, address: address, provider: "Outlook"))
        } catch let e as NSError where e.domain == "com.apple.AuthenticationServices.WebAuthenticationSession" && e.code == 1 {
            // cancelled
        } catch { errorMessage = error.localizedDescription }
    }

    /// Checks the password by signing in before saving anything.
    func addIMAP(provider: String, host: String, address: String, password: String) async -> Bool {
        let client = IMAPClient(host: host)
        do {
            try await client.connect()
            try await client.login(user: address, password: password)
            await client.logout()
        } catch {
            client.close()
            errorMessage = (error as? LocalizedError)?.errorDescription ?? "Couldn't connect to \(host)."
            return false
        }
        let acct = MailAccount(kind: .imap, address: address, host: host, provider: provider)
        Keychain.set(password, for: acct.id)
        add(acct)
        return true
    }

    private func add(_ a: MailAccount) {
        accounts.removeAll { $0.id == a.id }
        accounts.append(a)
        save()
    }

    func remove(_ a: MailAccount) {
        switch a.kind {
        case .gmail: gmail.signOut()
        case .outlook: outlook.signOut(address: a.address)
        case .imap: Keychain.delete(a.id)
        }
        accounts.removeAll { $0.id == a.id }
        save()
    }

    /// Scans every account and returns parsed bills and appointments not seen before.
    func scanAll(days: Int, skip: Set<String>) async -> [ExtractedItem] {
        isScanning = true
        defer { isScanning = false; progress = "" }
        var items: [ExtractedItem] = []
        var problems: [String] = []
        for a in allAccounts {
            progress = "Reading \(a.address)"
            do {
                switch a.kind {
                case .gmail:
                    items += await gmail.scan(days: days, skip: skip)
                    if let e = gmail.errorMessage { problems.append(e); gmail.errorMessage = nil }
                case .outlook:
                    let mails = try await outlook.fetch(address: a.address, days: days, limit: 75)
                    items += mails.filter { !skip.contains($0.id) }.compactMap(EmailParser.parse)
                case .imap:
                    items += try await scanIMAP(a, days: days, skip: skip)
                }
            } catch {
                problems.append("\(a.address): \((error as? LocalizedError)?.errorDescription ?? error.localizedDescription)")
            }
        }
        if !problems.isEmpty { errorMessage = problems.joined(separator: "\n") }
        return items
    }

    private func scanIMAP(_ a: MailAccount, days: Int, skip: Set<String>) async throws -> [ExtractedItem] {
        guard let host = a.host, let password = Keychain.get(a.id) else {
            throw IMAPClient.Failure(errorDescription: "Please re-add this account.")
        }
        let client = IMAPClient(host: host)
        try await client.connect()
        defer { client.close() }
        try await client.login(user: a.address, password: password)
        try await client.examineInbox()
        let terms = ["bill", "statement", "invoice", "payment", "due", "premium", "autopay", "mortgage", "HOA", "tax",
                     "installment", "subscription", "renewal", "appointment", "visit", "receipt", "reminder"]
        let since = Calendar.current.date(byAdding: .day, value: -days, to: .now)!
        let uids = try await client.search(since: since, subjectTerms: terms).suffix(75).reversed()
        var out: [ExtractedItem] = []
        for (i, uid) in uids.enumerated() {
            let id = "imap:\(a.address.lowercased()):\(uid)"
            if skip.contains(id) { continue }
            progress = "Reading \(a.address) (\(i + 1) of \(uids.count))"
            let raw = try await client.fetchRaw(uid: uid)
            let part = MIME.parse(raw)
            let received = part.headers["date"].flatMap(Self.rfc2822) ?? .now
            let email = Email(id: id, from: MIME.decodeWords(part.headers["from"] ?? ""),
                              subject: MIME.decodeWords(part.headers["subject"] ?? ""),
                              received: received, text: MIME.text(of: part))
            if let item = EmailParser.parse(email) { out.append(item) }
        }
        await client.logout()
        return out
    }

    private static func rfc2822(_ s: String) -> Date? {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX")
        for fmt in ["EEE, d MMM yyyy HH:mm:ss Z", "d MMM yyyy HH:mm:ss Z", "EEE, d MMM yyyy HH:mm Z"] {
            f.dateFormat = fmt
            if let d = f.date(from: s.components(separatedBy: " (").first ?? s) { return d }
        }
        return nil
    }
}
