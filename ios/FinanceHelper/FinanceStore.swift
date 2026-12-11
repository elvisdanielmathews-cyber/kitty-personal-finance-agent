import Foundation
import Observation
import UserNotifications

@MainActor
@Observable
final class FinanceStore {
    var showSampleData: Bool = UserDefaults.standard.object(forKey: "showSampleData") as? Bool ?? true {
        didSet { UserDefaults.standard.set(showSampleData, forKey: "showSampleData") }
    }
    private(set) var importedBills: [Bill] = FinanceStore.load("importedBills") ?? []
    private(set) var importedAppointments: [Appointment] = FinanceStore.load("importedAppointments") ?? []

    var bills: [Bill] { (showSampleData ? SampleData.bills : []) + importedBills }
    var appointments: [Appointment] {
        ((showSampleData ? SampleData.appointments : []) + importedAppointments)
            .filter { $0.date >= .today }.sorted { $0.date < $1.date }
    }
    var cards: [CreditCard] { showSampleData ? SampleData.cards : [] }
    var spending: [SpendCategory] { showSampleData ? SampleData.spending : [] }

    /// Email message ids already imported or dismissed, so a rescan doesn't offer them again.
    private(set) var seenEmailIDs: Set<String> = Set(UserDefaults.standard.stringArray(forKey: "seenEmailIDs") ?? [])

    /// Called after any change worth saving to the server.
    var onChange: (() -> Void)?
    var onDelete: ((String) -> Void)?

    /// Adds bills from the server that aren't on this phone yet, and applies their paid/reminder state.
    func mergeRemote(_ remote: [(bill: Bill, paid: Bool, remind: Bool)]) {
        let have = Set(importedBills.compactMap(\.emailID))
        let fresh = remote.filter { !have.contains($0.bill.emailID ?? "") }.map(\.bill)
        importedBills += fresh
        for r in remote {
            let k = key(r.bill)
            if r.paid { paidKeys.insert(k) }
            if r.remind { reminderKeys.insert(k) }
        }
        FinanceStore.save(importedBills, "importedBills")
        UserDefaults.standard.set(Array(paidKeys), forKey: "paidKeys")
        UserDefaults.standard.set(Array(reminderKeys), forKey: "reminderKeys")
    }

    func importFromEmail(bills newBills: [Bill], appointments newAppts: [Appointment], seen ids: [String]) {
        importedBills += newBills
        importedAppointments += newAppts
        seenEmailIDs.formUnion(ids)
        FinanceStore.save(importedBills, "importedBills")
        FinanceStore.save(importedAppointments, "importedAppointments")
        UserDefaults.standard.set(Array(seenEmailIDs), forKey: "seenEmailIDs")
        onChange?()
    }

    func deleteImported(_ bill: Bill) {
        importedBills.removeAll { $0.id == bill.id }
        FinanceStore.save(importedBills, "importedBills")
        if let ext = bill.emailID { onDelete?(ext) }
    }

    func clearImported() {
        importedBills = []; importedAppointments = []; seenEmailIDs = []
        FinanceStore.save(importedBills, "importedBills")
        FinanceStore.save(importedAppointments, "importedAppointments")
        UserDefaults.standard.removeObject(forKey: "seenEmailIDs")
    }

    private static func load<T: Decodable>(_ key: String) -> T? {
        UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
    }
    private static func save<T: Encodable>(_ value: T, _ key: String) {
        UserDefaults.standard.set(try? JSONEncoder().encode(value), forKey: key)
    }

    /// Bills are keyed by name + category so paid marks survive relaunch with sample data.
    private(set) var paidKeys: Set<String> = Set(UserDefaults.standard.stringArray(forKey: "paidKeys") ?? [])
    private(set) var reminderKeys: Set<String> = Set(UserDefaults.standard.stringArray(forKey: "reminderKeys") ?? [])
    var reminderDaysBefore = 3

    func key(_ bill: Bill) -> String { bill.emailID ?? (bill.name + "|" + bill.category.rawValue) }
    func isPaid(_ bill: Bill) -> Bool { paidKeys.contains(key(bill)) }
    func hasReminder(_ bill: Bill) -> Bool { reminderKeys.contains(key(bill)) }

    var openBills: [Bill] { bills.filter { !isPaid($0) }.sorted { $0.dueDate < $1.dueDate } }
    var overdue: [Bill] { openBills.filter(\.isOverdue) }
    func due(within days: Int) -> [Bill] { openBills.filter { (0...days).contains($0.dueDate.daysFromToday) } }

    var totalCardBalance: Double { cards.reduce(0) { $0 + $1.balance } }
    var totalCardLimit: Double { max(cards.reduce(0) { $0 + $1.limit }, 1) }
    var totalSpent: Double { spending.reduce(0) { $0 + $1.spent } }
    var totalBudget: Double { spending.reduce(0) { $0 + $1.budget } }

    func togglePaid(_ bill: Bill) {
        let k = key(bill)
        if paidKeys.contains(k) { paidKeys.remove(k) } else {
            paidKeys.insert(k)
            cancelReminder(for: bill)
        }
        UserDefaults.standard.set(Array(paidKeys), forKey: "paidKeys")
        onChange?()
    }

    func toggleReminder(_ bill: Bill) async {
        let k = key(bill)
        if reminderKeys.contains(k) {
            reminderKeys.remove(k)
            cancelReminder(for: bill)
        } else {
            let center = UNUserNotificationCenter.current()
            let granted = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
            guard granted else { return }
            let content = UNMutableNotificationContent()
            content.title = "\(bill.name) is due soon"
            content.body = "\(bill.amount.currency) due \(bill.dueDate.formatted(date: .abbreviated, time: .omitted))."
            content.sound = .default
            var fire = bill.dueDate.adding(days: -reminderDaysBefore)
            fire = Calendar.current.date(bySettingHour: 9, minute: 0, second: 0, of: fire)!
            if fire < .now { fire = .now.addingTimeInterval(10) }
            let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: fire)
            let request = UNNotificationRequest(identifier: k, content: content,
                                                trigger: UNCalendarNotificationTrigger(dateMatching: comps, repeats: false))
            try? await center.add(request)
            reminderKeys.insert(k)
        }
        UserDefaults.standard.set(Array(reminderKeys), forKey: "reminderKeys")
        onChange?()
    }

    private func cancelReminder(for bill: Bill) {
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [key(bill)])
    }

    /// Rule-based advice for now; later generated by Claude from real transactions.
    var advice: [(title: String, detail: String)] {
        var out: [(title: String, detail: String)] = []
        for b in overdue {
            out.append(("Pay \(b.name.lowercased()) today", "It is \(-b.dueDate.daysFromToday) day(s) past due; late fees usually follow a short grace period."))
        }
        if let worst = cards.max(by: { $0.utilization < $1.utilization }), worst.utilization > 0.3 {
            let extra = (worst.balance - worst.limit * 0.3).rounded(.up)
            out.append(("Put \(extra.wholeCurrency) extra toward the \(worst.name.lowercased())", "It is at \(Int(worst.utilization * 100))% of its limit at \(worst.apr)% APR. Under 30% helps your credit score."))
        }
        for s in spending where s.spent > s.budget {
            out.append(("\(s.name) is \((s.spent - s.budget).wholeCurrency) over budget", "Hold it flat for the rest of the month to stay inside your total budget."))
        }
        let subs = bills.filter { $0.category == .subscriptions }
        let subTotal = subs.reduce(0) { $0 + $1.amount }
        if let top = subs.max(by: { $0.amount < $1.amount }) {
            out.append(("Subscriptions cost \(subTotal.currency) a month", "\(top.name) is the largest at \(top.amount.currency). Cancel anything you no longer use."))
        }
        let taxes = openBills.filter { $0.category == .tax }
        if !taxes.isEmpty {
            out.append(("Set aside \(taxes.reduce(0) { $0 + $1.amount }.wholeCurrency) for taxes", taxes.map { "\($0.name) due \($0.dueDate.formatted(.dateTime.month().day()))" }.joined(separator: "; ") + "."))
        }
        return out
    }
}
