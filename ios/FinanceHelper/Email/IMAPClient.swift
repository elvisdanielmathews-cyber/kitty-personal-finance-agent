import Foundation
import Network

/// A tiny read-only IMAP client (TLS, port 993) for Yahoo, iCloud, AOL and other providers
/// that allow app passwords. It only uses EXAMINE, SEARCH and FETCH with BODY.PEEK,
/// so it never changes, moves or marks mail as read.
final class IMAPClient {
    struct Failure: LocalizedError { let errorDescription: String? }

    private let connection: NWConnection
    private var buffer = Data()
    private var tagCounter = 0

    init(host: String, port: UInt16 = 993) {
        connection = NWConnection(host: NWEndpoint.Host(host), port: NWEndpoint.Port(rawValue: port)!, using: .tls)
    }

    func connect() async throws {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
            var resumed = false
            connection.stateUpdateHandler = { state in
                guard !resumed else { return }
                switch state {
                case .ready: resumed = true; cont.resume()
                case .failed(let e), .waiting(let e): resumed = true; cont.resume(throwing: e)
                default: break
                }
            }
            connection.start(queue: .global())
        }
        _ = try await readUntil { $0.contains("\r\n") }   // server greeting
    }

    func close() { connection.cancel() }

    func login(user: String, password: String) async throws {
        let r = try await command("LOGIN \(quote(user)) \(quote(password))")
        guard r.ok else { throw Failure(errorDescription: "Sign-in failed. Check the email address and app password.") }
    }

    func examineInbox() async throws {
        let r = try await command("EXAMINE INBOX")
        guard r.ok else { throw Failure(errorDescription: "Couldn't open the inbox.") }
    }

    /// UIDs of messages since `date` whose subject contains any of `terms`.
    func search(since date: Date, subjectTerms terms: [String]) async throws -> [Int] {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "d-MMM-yyyy"
        // IMAP OR is binary: OR a (OR b (OR c d))
        func orChain(_ t: ArraySlice<String>) -> String {
            if t.count == 1 { return "SUBJECT \(quote(t.first!))" }
            return "OR SUBJECT \(quote(t.first!)) (\(orChain(t.dropFirst())))"
        }
        let r = try await command("UID SEARCH SINCE \(f.string(from: date)) (\(orChain(terms[...])))")
        guard r.ok else { throw Failure(errorDescription: "Search failed.") }
        let line = r.text.components(separatedBy: "\r\n").first { $0.hasPrefix("* SEARCH") } ?? ""
        return line.split(separator: " ").dropFirst(2).compactMap { Int($0) }
    }

    /// Raw message (first ~60 KB), not marking it as read.
    func fetchRaw(uid: Int) async throws -> String {
        let r = try await command("UID FETCH \(uid) (BODY.PEEK[]<0.60000>)")
        guard r.ok, let open = r.text.range(of: "{"), let close = r.text.range(of: "}\r\n", range: open.upperBound..<r.text.endIndex),
              let n = Int(r.text[open.upperBound..<close.lowerBound]) else { return "" }
        let bytes = Array(r.text[close.upperBound...].utf8.prefix(n))
        return String(decoding: bytes, as: UTF8.self)
    }

    func logout() async { _ = try? await command("LOGOUT"); close() }

    // MARK: - Plumbing

    private func quote(_ s: String) -> String {
        "\"" + s.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"") + "\""
    }

    private func command(_ cmd: String) async throws -> (ok: Bool, text: String) {
        tagCounter += 1
        let tag = "K\(tagCounter)"
        try await send("\(tag) \(cmd)\r\n")
        let text = try await readUntil { s in
            s.hasPrefix("\(tag) ") || s.contains("\r\n\(tag) ")
        }
        // The tagged status line is the last line.
        let status = text.components(separatedBy: "\r\n").last { $0.hasPrefix("\(tag) ") } ?? ""
        return (status.hasPrefix("\(tag) OK"), text)
    }

    private func send(_ s: String) async throws {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
            connection.send(content: Data(s.utf8), completion: .contentProcessed { e in
                if let e { cont.resume(throwing: e) } else { cont.resume() }
            })
        }
    }

    /// Reads until `done` is true for the accumulated text and it ends with CRLF.
    private func readUntil(_ done: (String) -> Bool) async throws -> String {
        while true {
            let s = String(decoding: buffer, as: UTF8.self)
            if s.hasSuffix("\r\n"), done(s) { buffer.removeAll(); return s }
            let chunk: Data = try await withCheckedThrowingContinuation { cont in
                connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { data, _, complete, error in
                    if let error { cont.resume(throwing: error) }
                    else if let data, !data.isEmpty { cont.resume(returning: data) }
                    else if complete { cont.resume(throwing: Failure(errorDescription: "Mail server closed the connection.")) }
                    else { cont.resume(returning: Data()) }
                }
            }
            buffer.append(chunk)
        }
    }
}
