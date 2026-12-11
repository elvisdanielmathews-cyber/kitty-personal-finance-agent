import Foundation

struct Email {
    let id: String
    let from: String
    let subject: String
    let received: Date
    let text: String
}

/// What the parser found in one email. The user reviews these before they're added.
struct ExtractedItem: Identifiable {
    enum Kind { case bill, appointment }
    var id: String { emailID }
    let emailID: String
    var kind: Kind
    var name: String
    var category: BillCategory
    var amount: Double?
    var date: Date?
    var subject: String
    var from: String
    var autopay: Bool
}

/// On-device rules that pull amount, due date and type out of bill and appointment emails.
/// Nothing leaves the phone. A later version can send unclear emails to Claude for extraction.
enum EmailParser {
    private static let categoryWords: [(BillCategory, [String])] = [
        (.insurance, ["dental", "vision", "medical", "health plan", "health insurance", "insurance", "premium", "policy"]),
        (.housing, ["mortgage", "escrow", "hoa", "homeowners association", "association dues", "rent"]),
        (.tax, ["property tax", "irs", "estimated tax", "tax payment", "franchise tax", "tax bill"]),
        (.creditCards, ["credit card", "card statement", "card ending", "minimum payment", "statement balance"]),
        (.auto, ["auto loan", "car payment", "vehicle", "auto finance", "motor"]),
        (.installments, ["installment", "pay in 4", "pay-in-4", "affirm", "klarna", "afterpay", "financing plan"]),
        (.utilities, ["electric", "energy", "power", "water", "sewer", "gas service", "utility", "internet", "wireless", "broadband", "trash"]),
        (.subscriptions, ["subscription", "membership", "renewal", "renews", "monthly plan"]),
    ]
    private static let appointmentWords = ["appointment", "your visit", "scheduled for", "check-in", "reservation confirmed"]
    private static let amountLabels = ["amount due", "total due", "balance due", "payment due", "minimum payment due",
                                       "minimum payment", "statement balance", "new balance", "premium", "amount", "total"]

    static func parse(_ email: Email) -> ExtractedItem? {
        let text = (email.subject + "\n" + email.text).prefix(8000)
        let lower = text.lowercased()
        let senderName = displayName(email.from)

        if appointmentWords.contains(where: { lower.contains($0) }) {
            let date = firstDate(in: String(text), after: appointmentWords, notBefore: email.received, wantTime: true)
            guard let date else { return nil }
            return ExtractedItem(emailID: email.id, kind: .appointment, name: tidy(email.subject, fallback: senderName),
                                 category: category(for: lower), amount: amount(in: String(text)), date: date,
                                 subject: email.subject, from: email.from, autopay: false)
        }

        guard let amt = amount(in: String(text)) else { return nil }
        let due = firstDate(in: String(text), after: ["due", "pay by", "payment date", "will be withdrawn", "will be charged", "renews on", "draft"],
                            notBefore: email.received.adding(days: -5), wantTime: false)
        let isBillLike = due != nil || ["due", "statement", "invoice", "bill", "premium"].contains(where: { lower.contains($0) })
        guard isBillLike else { return nil }
        let autopay = ["autopay", "auto pay", "automatic payment", "will be withdrawn", "will be charged", "auto-draft"].contains(where: { lower.contains($0) })
        return ExtractedItem(emailID: email.id, kind: .bill, name: senderName.isEmpty ? tidy(email.subject, fallback: "Bill") : senderName,
                             category: category(for: lower), amount: amt, date: due, subject: email.subject,
                             from: email.from, autopay: autopay)
    }

    static func category(for lower: String) -> BillCategory {
        categoryWords.first { $0.1.contains(where: { lower.contains($0) }) }?.0 ?? .other
    }

    /// Prefers an amount right after a label like "Amount due"; otherwise the largest $ figure.
    static func amount(in text: String) -> Double? {
        let money = "\\$\\s?([0-9]{1,3}(?:,[0-9]{3})*(?:\\.[0-9]{2})?|[0-9]+(?:\\.[0-9]{2})?)"
        for label in amountLabels {
            let pattern = "(?i)" + NSRegularExpression.escapedPattern(for: label) + "[^$\\n]{0,40}" + money
            if let v = firstCapture(pattern, in: text) { return v }
        }
        let all = matches("\(money)", in: text).compactMap { Double($0.replacingOccurrences(of: ",", with: "")) }
        return all.filter { $0 > 0 }.max()
    }

    /// Finds the first date that follows one of the keywords (within ~80 characters).
    static func firstDate(in text: String, after keywords: [String], notBefore: Date, wantTime: Bool) -> Date? {
        guard let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.date.rawValue) else { return nil }
        let ns = text as NSString
        let lower = text.lowercased() as NSString
        for kw in keywords {
            var search = NSRange(location: 0, length: lower.length)
            while true {
                let r = lower.range(of: kw, options: [], range: search)
                if r.location == NSNotFound { break }
                let window = NSRange(location: r.location, length: min(100, ns.length - r.location))
                if let m = detector.firstMatch(in: text, options: [], range: window), let d = m.date, d >= notBefore {
                    return wantTime ? d : Calendar.current.startOfDay(for: d)
                }
                search = NSRange(location: r.location + r.length, length: lower.length - r.location - r.length)
            }
        }
        return nil
    }

    static func displayName(_ from: String) -> String {
        if let lt = from.firstIndex(of: "<") {
            return from[..<lt].trimmingCharacters(in: CharacterSet(charactersIn: " \""))
        }
        return from.components(separatedBy: "@").first ?? from
    }

    private static func tidy(_ s: String, fallback: String) -> String {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        return t.isEmpty ? fallback : String(t.prefix(60))
    }

    private static func matches(_ pattern: String, in text: String) -> [String] {
        guard let re = try? NSRegularExpression(pattern: pattern) else { return [] }
        let ns = text as NSString
        return re.matches(in: text, range: NSRange(location: 0, length: ns.length)).compactMap {
            $0.numberOfRanges > 1 ? ns.substring(with: $0.range(at: 1)) : nil
        }
    }

    private static func firstCapture(_ pattern: String, in text: String) -> Double? {
        matches(pattern, in: text).first.flatMap { Double($0.replacingOccurrences(of: ",", with: "")) }
    }
}
