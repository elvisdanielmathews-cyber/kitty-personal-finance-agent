import SwiftUI

struct BillsView: View {
    @Environment(FinanceStore.self) private var store
    var embedded = false
    @State private var category: BillCategory?

    private var shown: [Bill] {
        store.bills.filter { category == nil || $0.category == category }.sorted { $0.dueDate < $1.dueDate }
    }

    var body: some View {
        if embedded { content } else { NavigationStack { content } }
    }

    private var content: some View {
        List {
            Section {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        Chip(title: "All", on: category == nil) { category = nil }
                        ForEach(BillCategory.allCases) { c in
                            Chip(title: c.rawValue, on: category == c) { category = c }
                        }
                    }
                }
                .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
                .listRowBackground(Color.clear)
            }
            Section {
                ForEach(shown) { bill in
                    BillRow(bill: bill)
                        .swipeActions(edge: .trailing) {
                            Button(store.isPaid(bill) ? "Undo" : "Paid") { store.togglePaid(bill) }.tint(Theme.accent)
                        }
                        .contextMenu {
                            if let src = bill.source { Text(src) }
                            if bill.emailID != nil {
                                Button("Delete", role: .destructive) { store.deleteImported(bill) }
                            }
                        }
                        .swipeActions(edge: .leading) {
                            Button(store.hasReminder(bill) ? "No reminder" : "Remind") { Task { await store.toggleReminder(bill) } }.tint(.orange)
                        }
                }
            } footer: {
                Text("Swipe left to mark paid, right to set a reminder \(store.reminderDaysBefore) days before. Touch and hold an emailed bill to see where it came from.")
            }
        }
        .scrollContentBackground(.hidden)
        .background(Theme.background)
        .navigationTitle("Bills")
    }
}

struct Chip: View {
    var title: String
    var on: Bool
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title).font(.subheadline.weight(.medium))
                .padding(.horizontal, 14).frame(minHeight: 36)
                .foregroundStyle(on ? Color(uiColor: .systemBackground) : .primary)
                .background(on ? Color.primary : Theme.panel, in: Capsule())
                .overlay(Capsule().stroke(Theme.track))
        }
        .buttonStyle(.plain)
    }
}

struct BillRow: View {
    @Environment(FinanceStore.self) private var store
    var bill: Bill
    var compact = false

    private var whenText: String {
        let n = bill.dueDate.daysFromToday
        if n < 0 { return "\(-n) day\(n == -1 ? "" : "s") late" }
        if n == 0 { return "Today" }
        return "in \(n) day\(n == 1 ? "" : "s")"
    }

    var body: some View {
        let paid = store.isPaid(bill)
        HStack(spacing: 12) {
            Image(systemName: bill.category.symbol)
                .frame(width: 32, height: 32)
                .foregroundStyle(Theme.accent)
                .background(Theme.track.opacity(0.6), in: RoundedRectangle(cornerRadius: 8))
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(bill.name).font(.body.weight(.semibold)).lineLimit(1)
                    if store.hasReminder(bill) { Image(systemName: "bell.fill").font(.caption).foregroundStyle(.orange) }
                }
                Text("\(bill.dueDate.formatted(.dateTime.month(.abbreviated).day())), \(whenText)\(bill.autopay ? " · Autopay" : "")")
                    .font(.subheadline)
                    .foregroundStyle(bill.isOverdue && !paid ? Theme.alert : .secondary)
            }
            Spacer()
            Text(bill.amount.currency).font(.body.weight(.bold)).monospacedDigit().strikethrough(paid)
            if !compact {
                Button { store.togglePaid(bill) } label: {
                    Image(systemName: paid ? "checkmark.circle.fill" : "circle").font(.title2)
                }
                .buttonStyle(.plain)
                .foregroundStyle(paid ? Theme.accent : .secondary)
                .accessibilityLabel(paid ? "Mark unpaid" : "Mark paid")
            }
        }
        .opacity(paid ? 0.5 : 1)
    }
}
