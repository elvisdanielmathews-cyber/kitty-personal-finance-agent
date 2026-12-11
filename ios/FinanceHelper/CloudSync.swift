import Foundation
import Observation
import Supabase
import GoogleSignIn

/// Keeps bills in Kitty's Supabase backend so they survive reinstalls and show up on other devices.
/// Signs in to Supabase with the same Google account (ID token), so there's no extra password.
/// Row level security on the server means each person can only see their own rows.
@MainActor
@Observable
final class CloudSync {
    static var url: URL? { (Bundle.main.object(forInfoDictionaryKey: "SupabaseURL") as? String).flatMap(URL.init(string:)) }
    static var key: String { Bundle.main.object(forInfoDictionaryKey: "SupabaseAnonKey") as? String ?? "" }
    static var isConfigured: Bool { url != nil && !key.isEmpty && !key.contains("PASTE") }

    let client: SupabaseClient?
    private(set) var userEmail: String?
    private(set) var lastSync: Date?
    var errorMessage: String?

    init() {
        client = Self.isConfigured ? SupabaseClient(supabaseURL: Self.url!, supabaseKey: Self.key) : nil
    }

    func restore() async {
        guard let client, let session = try? await client.auth.session else { return }
        userEmail = session.user.email
    }

    /// Uses the Google account already signed in on the phone.
    func signInWithGoogle() async {
        guard let client, let user = GIDSignIn.sharedInstance.currentUser,
              let idToken = user.idToken?.tokenString else { return }
        do {
            let session = try await client.auth.signInWithIdToken(credentials: OpenIDConnectCredentials(
                provider: .google, idToken: idToken, accessToken: user.accessToken.tokenString))
            userEmail = session.user.email
        } catch {
            errorMessage = "Couldn't connect to Kitty's server: \(error.localizedDescription)"
        }
    }

    func signOut() async {
        try? await client?.auth.signOut()
        userEmail = nil
    }

    // MARK: - Bills

    private struct UploadBill: Encodable {
        let name: String, category: String, amount: Double, due_date: String, autopay: Bool
        let paid_at: Date?, remind: Bool, source: String, source_detail: String?, external_id: String

        // Always send paid_at (null clears it when a bill is marked unpaid).
        enum CodingKeys: String, CodingKey { case name, category, amount, due_date, autopay, paid_at, remind, source, source_detail, external_id }
        func encode(to encoder: Encoder) throws {
            var c = encoder.container(keyedBy: CodingKeys.self)
            try c.encode(name, forKey: .name); try c.encode(category, forKey: .category)
            try c.encode(amount, forKey: .amount); try c.encode(due_date, forKey: .due_date)
            try c.encode(autopay, forKey: .autopay); try c.encode(paid_at, forKey: .paid_at)
            try c.encode(remind, forKey: .remind); try c.encode(source, forKey: .source)
            try c.encodeIfPresent(source_detail, forKey: .source_detail); try c.encode(external_id, forKey: .external_id)
        }
    }

    private struct DownloadBill: Decodable {
        let id: UUID; let name: String; let category: String; let amount: Double; let due_date: String
        let autopay: Bool; let paid_at: String?; let remind: Bool; let source: String
        let source_detail: String?; let external_id: String?
    }

    private static let day: DateFormatter = {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f
    }()

    /// Uploads bills that came from email or the bank (sample data never leaves the phone).
    func push(_ bills: [Bill], paid: (Bill) -> Bool, remind: (Bill) -> Bool) async {
        guard let client, userEmail != nil else { return }
        let rows = bills.compactMap { b -> UploadBill? in
            guard let ext = b.emailID else { return nil }
            return UploadBill(name: b.name, category: b.category.rawValue, amount: b.amount,
                              due_date: Self.day.string(from: b.dueDate), autopay: b.autopay,
                              paid_at: paid(b) ? Date() : nil, remind: remind(b),
                              source: ext.hasPrefix("plaid:") ? "plaid" : "email",
                              source_detail: b.source, external_id: ext)
        }
        guard !rows.isEmpty else { return }
        do {
            try await client.from("bills").upsert(rows, onConflict: "user_id,external_id").execute()
            lastSync = .now
        } catch {
            errorMessage = "Couldn't save to Kitty's server: \(error.localizedDescription)"
        }
    }

    func delete(externalID: String) async {
        guard let client, userEmail != nil else { return }
        _ = try? await client.from("bills").delete().eq("external_id", value: externalID).execute()
    }

    /// Everything saved on the server, as local bills plus their paid/reminder state.
    func pull() async -> [(bill: Bill, paid: Bool, remind: Bool)]? {
        guard let client, userEmail != nil else { return nil }
        do {
            let rows: [DownloadBill] = try await client.from("bills").select().execute().value
            lastSync = .now
            return rows.compactMap { r in
                guard let due = Self.day.date(from: r.due_date) else { return nil }
                let bill = Bill(name: r.name, category: BillCategory(rawValue: r.category) ?? .other, amount: r.amount,
                                dueDate: due, autopay: r.autopay, source: r.source_detail,
                                emailID: r.external_id ?? "cloud:" + r.id.uuidString)
                return (bill, r.paid_at != nil, r.remind)
            }
        } catch {
            errorMessage = "Couldn't load from Kitty's server: \(error.localizedDescription)"
            return nil
        }
    }
}
