import Foundation
import Observation
import UIKit
import GoogleSignIn

/// Read-only Gmail access. Signs in with Google, then searches the inbox for
/// bill, statement, insurance and appointment emails. Never sends, changes or deletes mail.
@MainActor
@Observable
final class GmailService {
    static let readOnlyScope = "https://www.googleapis.com/auth/gmail.readonly"

    private(set) var signedInEmail: String?
    private(set) var isWorking = false
    private(set) var progress = ""
    var errorMessage: String?

    /// Gmail search used to find money-related mail from the last `days` days.
    static func query(days: Int) -> String {
        let terms = ["bill", "statement", "invoice", "\"amount due\"", "\"payment due\"", "\"due date\"",
                     "\"minimum payment\"", "premium", "autopay", "mortgage", "HOA", "\"property tax\"",
                     "installment", "subscription", "renewal", "appointment", "\"your visit\""]
        return "newer_than:\(days)d (\(terms.joined(separator: " OR "))) -category:promotions -category:social"
    }

    /// False until a real Google client ID replaces the placeholder in project.yml.
    /// Google's SDK crashes if asked to sign in without one, so every entry point checks this.
    static var isConfigured: Bool {
        let id = Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String ?? ""
        return !id.isEmpty && !id.contains("PASTE_YOUR_ID")
    }

    func restore() async {
        guard Self.isConfigured else { return }
        guard let user = try? await GIDSignIn.sharedInstance.restorePreviousSignIn(),
              user.grantedScopes?.contains(Self.readOnlyScope) == true else { return }
        signedInEmail = user.profile?.email
    }

    func signIn() async {
        guard Self.isConfigured else {
            errorMessage = "Google sign-in isn't set up yet. Add your Google client ID to project.yml (see the README), then rebuild."
            return
        }
        guard let root = UIApplication.shared.connectedScenes
            .compactMap({ ($0 as? UIWindowScene)?.keyWindow?.rootViewController }).first else { return }
        let top = root.presentedViewController ?? root
        do {
            let result = try await GIDSignIn.sharedInstance.signIn(withPresenting: top, hint: nil,
                                                                   additionalScopes: [Self.readOnlyScope])
            guard result.user.grantedScopes?.contains(Self.readOnlyScope) == true else {
                errorMessage = "Gmail read access wasn't granted. Tick the Gmail box on Google's screen to let the app read your bills."
                return
            }
            signedInEmail = result.user.profile?.email
        } catch {
            if (error as NSError).code != GIDSignInError.canceled.rawValue { errorMessage = error.localizedDescription }
        }
    }

    func signOut() {
        GIDSignIn.sharedInstance.signOut()
        signedInEmail = nil
    }

    /// Fetches matching emails and runs them through the parser. Skips ids in `skip`.
    func scan(days: Int = 90, limit: Int = 75, skip: Set<String>) async -> [ExtractedItem] {
        guard let user = GIDSignIn.sharedInstance.currentUser else { return [] }
        isWorking = true
        defer { isWorking = false; progress = "" }
        do {
            let token = try await user.refreshTokensIfNeeded().accessToken.tokenString
            progress = "Searching your inbox"
            var comps = URLComponents(string: "https://gmail.googleapis.com/gmail/v1/users/me/messages")!
            comps.queryItems = [.init(name: "q", value: Self.query(days: days)), .init(name: "maxResults", value: String(limit))]
            let list: MessageList = try await get(comps.url!, token: token)
            let ids = (list.messages ?? []).map(\.id).filter { !skip.contains($0) }
            var items: [ExtractedItem] = []
            for (i, id) in ids.enumerated() {
                progress = "Reading email \(i + 1) of \(ids.count)"
                let url = URL(string: "https://gmail.googleapis.com/gmail/v1/users/me/messages/\(id)?format=full")!
                let msg: Message = try await get(url, token: token)
                if let item = EmailParser.parse(msg.toEmail()) { items.append(item) }
            }
            return items
        } catch {
            errorMessage = "Couldn't read Gmail: \(error.localizedDescription)"
            return []
        }
    }

    private func get<T: Decodable>(_ url: URL, token: String) async throws -> T {
        var req = URLRequest(url: url)
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let (data, resp) = try await URLSession.shared.data(for: req)
        if let http = resp as? HTTPURLResponse, !(200..<300).contains(http.statusCode) {
            throw NSError(domain: "Gmail", code: http.statusCode,
                          userInfo: [NSLocalizedDescriptionKey: "Gmail returned error \(http.statusCode)"])
        }
        return try JSONDecoder().decode(T.self, from: data)
    }
}

// MARK: - Gmail API shapes

private struct MessageList: Decodable { struct Ref: Decodable { let id: String }; let messages: [Ref]? }

private struct Message: Decodable {
    struct Header: Decodable { let name: String; let value: String }
    struct Body: Decodable { let data: String? }
    struct Part: Decodable { let mimeType: String?; let headers: [Header]?; let body: Body?; let parts: [Part]? }
    let id: String
    let snippet: String?
    let internalDate: String?
    let payload: Part?

    func toEmail() -> Email {
        let headers = payload?.headers ?? []
        func header(_ n: String) -> String { headers.first { $0.name.caseInsensitiveCompare(n) == .orderedSame }?.value ?? "" }
        var plain = "", html = ""
        func walk(_ p: Part) {
            if let d = p.body?.data, let text = Self.decode(d) {
                if p.mimeType == "text/plain" { plain += text + "\n" } else if p.mimeType == "text/html" { html += text + "\n" }
            }
            p.parts?.forEach(walk)
        }
        if let payload { walk(payload) }
        let body = plain.isEmpty ? Self.stripHTML(html) : plain
        let received = internalDate.flatMap(Double.init).map { Date(timeIntervalSince1970: $0 / 1000) } ?? .now
        return Email(id: id, from: header("From"), subject: header("Subject"), received: received,
                     text: body.isEmpty ? (snippet ?? "") : body)
    }

    static func decode(_ base64url: String) -> String? {
        var s = base64url.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while s.count % 4 != 0 { s += "=" }
        return Data(base64Encoded: s).flatMap { String(data: $0, encoding: .utf8) }
    }

    static func stripHTML(_ html: String) -> String {
        html.replacingOccurrences(of: "<(style|script)[^>]*>[\\s\\S]*?</\\1>", with: " ", options: .regularExpression)
            .replacingOccurrences(of: "<br\\s*/?>|</p>|</div>|</tr>", with: "\n", options: [.regularExpression, .caseInsensitive])
            .replacingOccurrences(of: "<[^>]+>", with: " ", options: .regularExpression)
            .replacingOccurrences(of: "&nbsp;", with: " ").replacingOccurrences(of: "&amp;", with: "&")
            .replacingOccurrences(of: "&#36;", with: "$")
            .replacingOccurrences(of: "[ \\t]+", with: " ", options: .regularExpression)
    }
}
