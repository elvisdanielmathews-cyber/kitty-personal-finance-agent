import Foundation

enum BillCategory: String, CaseIterable, Codable, Identifiable {
    case insurance = "Insurance", housing = "Housing", tax = "Tax", utilities = "Utilities"
    case creditCards = "Credit cards", auto = "Auto", installments = "Installments", subscriptions = "Subscriptions", other = "Other"
    var id: String { rawValue }
    var symbol: String {
        switch self {
        case .insurance: "cross.case"
        case .housing: "house"
        case .tax: "building.columns"
        case .utilities: "bolt"
        case .creditCards: "creditcard"
        case .auto: "car"
        case .installments: "calendar.badge.clock"
        case .subscriptions: "repeat"
        case .other: "doc.text"
        }
    }
}

struct Bill: Identifiable, Codable, Hashable {
    var id = UUID()
    var name: String
    var category: BillCategory
    var amount: Double
    var dueDate: Date
    var autopay = false
    /// Where this came from, e.g. "Email: Acme Power <billing@...>". nil for sample data.
    var source: String? = nil
    var emailID: String? = nil
    var isOverdue: Bool { dueDate.daysFromToday < 0 }
}

struct CreditCard: Identifiable, Codable {
    var id = UUID()
    var name: String
    var last4: String
    var limit: Double
    var balance: Double
    var statementBalance: Double
    var minimumDue: Double
    var dueDate: Date
    var spentThisMonth: Double
    var apr: Double
    var utilization: Double { balance / limit }
}

struct Appointment: Identifiable, Codable {
    var id = UUID()
    var title: String
    var date: Date
    var note: String
    var emailID: String? = nil
}

struct SpendCategory: Identifiable, Codable {
    var id = UUID()
    var name: String
    var spent: Double
    var budget: Double
}

/// Sample data, dated relative to today. Replaced by Plaid + Gmail data in a later step.
enum SampleData {
    static func d(_ n: Int, hour: Int = 0, minute: Int = 0) -> Date {
        Calendar.current.date(bySettingHour: hour, minute: minute, second: 0, of: Date.today.adding(days: n))!
    }

    static let bills: [Bill] = [
        Bill(name: "Electricity", category: .utilities, amount: 118.40, dueDate: d(-1)),
        Bill(name: "Streaming video", category: .subscriptions, amount: 15.49, dueDate: d(2), autopay: true),
        Bill(name: "Medical insurance premium", category: .insurance, amount: 412, dueDate: d(3)),
        Bill(name: "Dental insurance", category: .insurance, amount: 38, dueDate: d(3)),
        Bill(name: "Vision insurance", category: .insurance, amount: 14, dueDate: d(3)),
        Bill(name: "Mortgage", category: .housing, amount: 2140, dueDate: d(5), autopay: true),
        Bill(name: "Laptop pay-later, 3 of 6", category: .installments, amount: 216.50, dueDate: d(6)),
        Bill(name: "Water and sewer", category: .utilities, amount: 64.20, dueDate: d(8)),
        Bill(name: "HOA dues", category: .housing, amount: 185, dueDate: d(9)),
        Bill(name: "Travel card statement", category: .creditCards, amount: 1284.33, dueDate: d(10)),
        Bill(name: "Music streaming", category: .subscriptions, amount: 11.99, dueDate: d(11), autopay: true),
        Bill(name: "Car payment, 29 of 60", category: .auto, amount: 489, dueDate: d(12), autopay: true),
        Bill(name: "Internet", category: .utilities, amount: 70, dueDate: d(14), autopay: true),
        Bill(name: "Cloud storage", category: .subscriptions, amount: 2.99, dueDate: d(16), autopay: true),
        Bill(name: "Auto insurance", category: .insurance, amount: 156, dueDate: d(17)),
        Bill(name: "Cashback card statement", category: .creditCards, amount: 642.10, dueDate: d(19)),
        Bill(name: "Phone installment, 14 of 24", category: .installments, amount: 41.67, dueDate: d(20)),
        Bill(name: "Gym membership", category: .subscriptions, amount: 39.99, dueDate: d(22), autopay: true),
        Bill(name: "Estimated tax, Q4", category: .tax, amount: 1200, dueDate: d(28)),
        Bill(name: "Property tax, 2nd half", category: .tax, amount: 2310, dueDate: d(45)),
    ]

    static let cards: [CreditCard] = [
        CreditCard(name: "Travel card", last4: "4821", limit: 12000, balance: 3420, statementBalance: 1284.33, minimumDue: 35, dueDate: d(10), spentThisMonth: 1980, apr: 24.99),
        CreditCard(name: "Cashback card", last4: "0937", limit: 6000, balance: 4410, statementBalance: 642.10, minimumDue: 45, dueDate: d(19), spentThisMonth: 1310, apr: 27.49),
        CreditCard(name: "Store card", last4: "2210", limit: 2500, balance: 180, statementBalance: 0, minimumDue: 0, dueDate: d(24), spentThisMonth: 180, apr: 29.99),
    ]

    static let appointments: [Appointment] = [
        Appointment(title: "Dental cleaning", date: d(4, hour: 9, minute: 30), note: "Dental plan, $25 copay expected"),
        Appointment(title: "Car service, 30k miles", date: d(9, hour: 8), note: "Dealer estimate about $140"),
        Appointment(title: "Eye exam", date: d(15, hour: 16, minute: 15), note: "Vision plan, $10 copay; $150 frames allowance"),
        Appointment(title: "Annual physical", date: d(27, hour: 11), note: "Preventive visit, $0 expected"),
        Appointment(title: "Tax prep with accountant", date: d(40, hour: 14), note: "Bring 1099s and mortgage interest statement"),
    ]

    static let spending: [SpendCategory] = [
        SpendCategory(name: "Groceries", spent: 612, budget: 700),
        SpendCategory(name: "Dining out", spent: 488, budget: 300),
        SpendCategory(name: "Gas", spent: 164, budget: 220),
        SpendCategory(name: "Shopping", spent: 530, budget: 400),
        SpendCategory(name: "Entertainment", spent: 96, budget: 150),
        SpendCategory(name: "Health", spent: 80, budget: 150),
        SpendCategory(name: "Household", spent: 142, budget: 200),
    ]
}
