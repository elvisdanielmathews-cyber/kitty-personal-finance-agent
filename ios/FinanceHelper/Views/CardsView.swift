import SwiftUI

struct CardsView: View {
    @Environment(FinanceStore.self) private var store

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("\(store.cards.reduce(0) { $0 + $1.spentThisMonth }.wholeCurrency) charged across all cards this month.")
                        .foregroundStyle(.secondary)
                    ForEach(store.cards) { c in
                        Panel {
                            HStack {
                                Text("\(c.name) ••\(c.last4)").font(.headline)
                                Spacer()
                                Text("APR \(c.apr, specifier: "%.2f")%").font(.subheadline).foregroundStyle(.secondary)
                            }
                            HStack(alignment: .firstTextBaseline) {
                                Text(c.balance.currency).font(.title.bold()).monospacedDigit()
                                Text("of \(c.limit.wholeCurrency)").foregroundStyle(.secondary)
                            }
                            ProgressBar(fraction: c.utilization, hot: c.utilization > 0.3)
                            Text("\(Int(c.utilization * 100))% used").font(.subheadline.weight(.semibold))
                                .foregroundStyle(c.utilization > 0.3 ? Theme.alert : .secondary)
                            Divider()
                            LabeledContent("Spent this month", value: c.spentThisMonth.currency)
                            if c.statementBalance > 0 {
                                LabeledContent("Statement balance", value: c.statementBalance.currency)
                                LabeledContent("Minimum due", value: c.minimumDue.currency)
                                LabeledContent("Due date", value: c.dueDate.formatted(.dateTime.month(.abbreviated).day()))
                            } else {
                                Text("No statement balance").foregroundStyle(.secondary)
                            }
                        }
                        .font(.subheadline)
                    }
                    Text("Sample data").font(.footnote).foregroundStyle(.secondary)
                }
                .padding()
            }
            .background(Theme.background)
            .navigationTitle("Credit cards")
        }
    }
}
