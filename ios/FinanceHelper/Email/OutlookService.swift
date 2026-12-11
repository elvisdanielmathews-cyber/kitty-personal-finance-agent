import Foundation
import AuthenticationServices
import CryptoKit
import UIKit

/// Outlook.com / Hotmail / Live / Microsoft 365 mail through Microsoft Graph.
/// Microsoft no longer allows passwords for third-party apps, so this signs in with
/// Microsoft's own page (OAuth with PKCE) and asks only for read access to mail.
@MainActor
final class OutlookService: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let scopes = "offline_access User.Read Mail.Read"
    static var clientID: String { Bundle.main.object(forInfoDictionaryKey: "MSClientID") as? String ?? "" }
    static var isConfigured: Bool { !clientID.isEmpty && !clientID.contains("PASTE") }
    static var redirectScheme: String { "msauth." + (Bundle.main.bundleIdentifier ?? "com.elvis.financehelper") }
    static var redirectURI: String { redirectScheme + "://auth" }
    private static let authority = "https://login.microsoftonline.com/common/oauth2/v2.0"

    struct Failure: LocalizedError { let errorDescription: String? }

    /// Opens Microsoft sign-in. Returns the signed-in address; stores the refresh token in the Keychain.
    func signIn() async throws -> String {
        guard Self.isConfigured else {
            throw Failure(errorDescription: "Outlook sign-in isn't set up yet. Add your Microsoft app's client ID (see the README).")
        }
        let verifier = Self.randomURLSafe(32)
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64URL
        var comps = URLComponents(string: Self.authority + "/authorize")!
        comps.queryItems = [
            .init(name: "client_id", value: Self.clientID), .init(name: "response_type", value: "code"),
            .init(name: "redirect_uri", value: Self.redirectURI), .init(name: "scope", value: Self.scopes),
            .init(name: "code_challenge", value: challenge), .init(name: "code_challenge_method", value: "S256"),
            .init(name: "prompt", value: "select_account"),
        ]
        let callback: URL = try await withCheckedThrowingContinuation { cont in
            let session = ASWebAuthenticationSession(url: comps.url!, callbackURLScheme: Self.redirectScheme) { url, error in
                if let url { cont.resume(returning: url) }
                else { cont.resume(throwing: error ?? Failure(errorDescription: "Sign-in was cancelled.")) }
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = false
            session.start()
        }
        guard let code = URLComponents(url: callback, resolvingAgainstBaseURL: false)?
            .queryItems?.first(where: { $0.name == "code" })?.value else {
            throw Failure(errorDescription: "Microsoft didn't return a sign-in code.")
        }
        let tokens = try await Self.token(["grant_type": "authorization_code", "code": code, "code_verifier": verifier])
        let me: Me = try await Self.graph("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", token: tokens.access)
        let address = me.mail ?? me.userPrincipalName ?? "Outlook"
        Keychain.set(tokens.refresh, for: "outlook:" + address)
        return address
    }

    /// Bill-like messages from the last `days` days.
    func fetch(address: String, days: Int, limit: Int) async throws -> [Email] {
        guard let refresh = Keychain.get("outlook:" + address) else {
            throw Failure(errorDescription: "Please reconnect \(address).")
        }
        let tokens = try await Self.token(["grant_type": "refresh_token", "refresh_token": refresh])
        Keychain.set(tokens.refresh, for: "outlook:" + address)
        let since = Calendar.current.date(byAdding: .day, value: -days, to: .now)!
        let iso = ISO8601DateFormatter().string(from: since)
        var comps = URLComponents(string: "https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages")!
        comps.queryItems = [
            .init(name: "$filter", value: "receivedDateTime ge \(iso)"),
            .init(name: "$orderby", value: "receivedDateTime desc"),
            .init(name: "$top", value: "200"),
            .init(name: "$select", value: "id,subject,from,receivedDateTime,bodyPreview"),
        ]
        let list: MessageList = try await Self.graph(comps.url!, token: tokens.access)
        let words = ["bill", "statement", "invoice", "payment", "due", "premium", "autopay", "mortgage", "hoa",
                     "tax", "installment", "subscription", "renewal", "appointment", "visit", "receipt", "reminder"]
        let likely = list.value.filter { m in
            let s = ((m.subject ?? "") + " " + (m.bodyPreview ?? "")).lowercased()
            return words.contains { s.contains($0) }
        }.prefix(limit)
        var out: [Email] = []
        for m in likely {
            let full: FullMessage = try await Self.graph(
                URL(string: "https://graph.microsoft.com/v1.0/me/messages/\(m.id)?$select=body")!,
                token: tokens.access, preferText: true)
            let from = m.from?.emailAddress
            out.append(Email(id: "outlook:" + m.id,
                             from: from.map { "\($0.name ?? "") <\($0.address ?? "")>" } ?? "",
                             subject: m.subject ?? "",
                             received: ISO8601DateFormatter().date(from: m.receivedDateTime ?? "") ?? .now,
                             text: full.body?.content ?? m.bodyPreview ?? ""))
        }
        return out
    }

    func signOut(address: String) { Keychain.delete("outlook:" + address) }

    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? ASPresentationAnchor()
        }
    }

    // MARK: - HTTP

    private struct Tokens { let access: String; let refresh: String }
    private struct Me: Decodable { let mail: String?; let userPrincipalName: String? }
    private struct MessageList: Decodable { let value: [Msg] }
    private struct Msg: Decodable {
        struct From: Decodable { struct Addr: Decodable { let name: String?; let address: String? }; let emailAddress: Addr? }
        let id: String; let subject: String?; let from: From?; let receivedDateTime: String?; let bodyPreview: String?
    }
    private struct FullMessage: Decodable { struct Body: Decodable { let content: String? }; let body: Body? }

    private static func token(_ params: [String: String]) async throws -> Tokens {
        var req = URLRequest(url: URL(string: authority + "/token")!)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var all = params
        all["client_id"] = clientID; all["redirect_uri"] = redirectURI; all["scope"] = scopes
        var comps = URLComponents(); comps.queryItems = all.map { URLQueryItem(name: $0.key, value: $0.value) }
        req.httpBody = comps.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B").data(using: .utf8)
        let (data, resp) = try await URLSession.shared.data(for: req)
        struct R: Decodable { let access_token: String?; let refresh_token: String?; let error_description: String? }
        let r = try JSONDecoder().decode(R.self, from: data)
        guard (resp as? HTTPURLResponse)?.statusCode == 200, let a = r.access_token, let rf = r.refresh_token else {
            throw Failure(errorDescription: r.error_description ?? "Microsoft sign-in failed.")
        }
        return Tokens(access: a, refresh: rf)
    }

    private static func graph<T: Decodable>(_ url: String, token: String) async throws -> T {
        try await graph(URL(string: url)!, token: token)
    }

    private static func graph<T: Decodable>(_ url: URL, token: String, preferText: Bool = false) async throws -> T {
        var req = URLRequest(url: url)
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        if preferText { req.setValue("outlook.body-content-type=\"text\"", forHTTPHeaderField: "Prefer") }
        let (data, resp) = try await URLSession.shared.data(for: req)
        guard (resp as? HTTPURLResponse)?.statusCode == 200 else {
            throw Failure(errorDescription: "Outlook returned error \((resp as? HTTPURLResponse)?.statusCode ?? 0).")
        }
        return try JSONDecoder().decode(T.self, from: data)
    }

    private static func randomURLSafe(_ n: Int) -> String {
        var bytes = [UInt8](repeating: 0, count: n)
        _ = SecRandomCopyBytes(kSecRandomDefault, n, &bytes)
        return Data(bytes).base64URL
    }
}

extension Data {
    var base64URL: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
