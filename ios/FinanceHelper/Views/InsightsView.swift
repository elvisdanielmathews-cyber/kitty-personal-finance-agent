import SwiftUI
import Charts

struct InsightsView: View {
    @Environment(FinanceStore.self) private var store

    /// Fraction of the month elapsed, used as the "on pace" marker.
    private var pace: Double {
        let cal = Calendar.current
        let days = Double(cal.range(of: .day, in: .month, for: .now)?.count ?? 30)
        return Double(cal.component(.day, from: .now)) / days
    }

    private struct DayTotal: Identifiable { let id: Int; let date: Date; let amount: Double; let overdue: Bool }

    private var next30: [DayTotal] {
        (0...30).map { i in
            let bills = store.openBills.filter { i == 0 ? $0.dueDate.daysFromToday <= 0 : $0.dueDate.daysFromToday == i }
            return DayTotal(id: i, date: Date.today.adding(days: i), amount: bills.reduce(0) { $0 + $1.amount }, overdue: bills.contains(where: \.isOverdue))
        }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], alignment: .leading, spacing: 16) {
                        Figure(value: store.overdue.reduce(0) { $0 + $1.amount }.currency, label: "Overdue now", alert: !store.overdue.isEmpty)
                        Figure(value: store.due(within: 14).reduce(0) { $0 + $1.amount }.wholeCurrency, label: "\(store.due(within: 14).count) bills in 14 days")
                        Figure(value: store.totalCardBalance.wholeCurrency, label: "Card balances, \(Int(store.totalCardBalance / store.totalCardLimit * 100))% of limits")
                        Figure(value: store.totalSpent.wholeCurrency, label: "Spent of \(store.totalBudget.wholeCurrency) budget")
                    }

                    Panel {
                        Text("Due over the next 30 days").font(.headline)
                        Chart(next30) { d in
                            BarMark(x: .value("Day", d.date, unit: .day), y: .value("Due", d.amount))
                                .foregroundStyle(d.overdue ? Theme.alert : Theme.accent)
                                .cornerRadius(3)
                        }
                        .chartXAxis {
                            AxisMarks(values: .stride(by: .day, count: 7)) {
                                AxisGridLine()
                                AxisValueLabel(format: .dateTime.month(.abbreviated).day())
                            }
                        }
                        .frame(height: 180)
                    }

                    Panel {
                        Text("Spending this month").font(.headline)
                        Text("The line on each bar is where you should be by today.").font(.footnote).foregroundStyle(.secondary)
                        ForEach(store.spending) { s in
                            VStack(alignment: .leading, spacing: 4) {
                                HStack {
                                    Text(s.name)
                                    Spacer()
                                    Text("\(s.spent.wholeCurrency) / \(s.budget.wholeCurrency)").monospacedDigit()
                                        .foregroundStyle(s.spent > s.budget ? Theme.alert : .primary)
                                }
                                .font(.subheadline)
                                ProgressBar(fraction: s.spent / s.budget, hot: s.spent > s.budget)
                                    .overlay(alignment: .leading) {
                                        GeometryReader { g in
                                            Rectangle().fill(Color.primary).frame(width: 2, height: 16)
                                                .offset(x: g.size.width * pace - 1, y: -3)
                                        }
                                    }
                            }
                        }
                    }
                    Panel {
                        Text("What to focus on").font(.headline)
                        ForEach(Array(store.advice.enumerated()), id: \.offset) { i, a in
                            HStack(alignment: .top, spacing: 12) {
                                Text("\(i + 1)").font(.subheadline.bold())
                                    .frame(width: 26, height: 26)
                                    .background(Theme.track, in: Circle())
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(a.title).font(.body.weight(.semibold))
                                    Text(a.detail).font(.subheadline).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                    Text("Sample data. Advice will come from your finance agent once accounts are connected.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                .padding()
            }
            .background(Theme.background)
            .navigationTitle("Insights")
        }
    }
}
