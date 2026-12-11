import Foundation

/// Just enough MIME to read bill emails fetched over IMAP: headers, multipart,
/// quoted-printable, base64 and RFC 2047 encoded words.
enum MIME {
    struct Part { var headers: [String: String]; var body: String }

    static func parse(_ raw: String) -> Part {
        let normalized = raw.replacingOccurrences(of: "\r\n", with: "\n")
        let split = normalized.range(of: "\n\n")
        let head = split.map { String(normalized[..<$0.lowerBound]) } ?? normalized
        let body = split.map { String(normalized[$0.upperBound...]) } ?? ""
        return Part(headers: headers(head), body: body)
    }

    static func headers(_ block: String) -> [String: String] {
        var out: [String: String] = [:]
        var last: String?
        for line in block.components(separatedBy: "\n") {
            if let f = line.first, f == " " || f == "\t", let k = last {
                out[k, default: ""] += " " + line.trimmingCharacters(in: .whitespaces)
            } else if let c = line.firstIndex(of: ":") {
                let k = line[..<c].lowercased()
                out[k] = line[line.index(after: c)...].trimmingCharacters(in: .whitespaces)
                last = k
            }
        }
        return out
    }

    /// Returns readable text: prefers text/plain, falls back to stripped text/html.
    static func text(of part: Part) -> String {
        var plain = "", html = ""
        collect(part, &plain, &html, depth: 0)
        if !plain.isEmpty { return plain }
        return stripHTML(html)
    }

    private static func collect(_ part: Part, _ plain: inout String, _ html: inout String, depth: Int) {
        let type = (part.headers["content-type"] ?? "text/plain").lowercased()
        if type.hasPrefix("multipart/"), depth < 6, let boundary = param("boundary", in: part.headers["content-type"] ?? "") {
            for chunk in part.body.components(separatedBy: "--" + boundary).dropFirst() {
                if chunk.hasPrefix("--") { break }
                collect(parse(String(chunk.drop(while: { $0 == "\n" }))), &plain, &html, depth: depth + 1)
            }
            return
        }
        let decoded = decodeBody(part.body, encoding: part.headers["content-transfer-encoding"], charset: param("charset", in: type))
        if type.hasPrefix("text/plain") { plain += decoded + "\n" } else if type.hasPrefix("text/html") { html += decoded + "\n" }
    }

    static func param(_ name: String, in header: String) -> String? {
        for piece in header.components(separatedBy: ";") {
            let kv = piece.split(separator: "=", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
            if kv.count == 2, kv[0].lowercased() == name { return kv[1].trimmingCharacters(in: CharacterSet(charactersIn: "\"")) }
        }
        return nil
    }

    static func decodeBody(_ body: String, encoding: String?, charset: String?) -> String {
        let enc = (encoding ?? "").lowercased()
        let cs: String.Encoding = (charset ?? "").lowercased().contains("8859") || (charset ?? "").lowercased().contains("1252") ? .isoLatin1 : .utf8
        if enc.contains("base64") {
            let compact = body.components(separatedBy: .whitespacesAndNewlines).joined()
            if let d = Data(base64Encoded: compact, options: .ignoreUnknownCharacters) {
                return String(data: d, encoding: cs) ?? String(decoding: d, as: UTF8.self)
            }
        }
        if enc.contains("quoted-printable") { return quotedPrintable(body, cs) }
        return body
    }

    static func quotedPrintable(_ s: String, _ cs: String.Encoding = .utf8) -> String {
        var bytes: [UInt8] = []
        let src = Array(s.replacingOccurrences(of: "=\n", with: "").utf8)
        var i = 0
        while i < src.count {
            if src[i] == UInt8(ascii: "="), i + 2 < src.count,
               let v = UInt8(String(bytes: src[(i + 1)...(i + 2)], encoding: .ascii) ?? "", radix: 16) {
                bytes.append(v); i += 3
            } else { bytes.append(src[i]); i += 1 }
        }
        return String(bytes: bytes, encoding: cs) ?? String(decoding: bytes, as: UTF8.self)
    }

    /// Decodes =?charset?B?...?= / =?charset?Q?...?= words in headers.
    static func decodeWords(_ s: String) -> String {
        guard s.contains("=?") else { return s }
        let re = try! NSRegularExpression(pattern: "=\\?([^?]+)\\?([bBqQ])\\?([^?]*)\\?=")
        var out = s
        for m in re.matches(in: s, range: NSRange(s.startIndex..., in: s)).reversed() {
            guard let whole = Range(m.range, in: s), let mode = Range(m.range(at: 2), in: s),
                  let text = Range(m.range(at: 3), in: s) else { continue }
            let t = String(s[text])
            let decoded: String
            if s[mode].lowercased() == "b" {
                decoded = Data(base64Encoded: t).flatMap { String(data: $0, encoding: .utf8) } ?? t
            } else {
                decoded = quotedPrintable(t.replacingOccurrences(of: "_", with: " "))
            }
            out.replaceSubrange(Range(m.range, in: out) ?? whole, with: decoded)
        }
        return out.replacingOccurrences(of: "?= =?", with: "")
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
