import SwiftUI

/// Home: one number, anything overdue, the next few bills and the next appointment.
/// Totals, the 30-day chart and budgets live in Insights.
struct DashboardView: View {
    @Environment(FinanceStore.self) private var store
    @Environment(GmailService.self) private var gmail
    @State private var showSettings = false

    private var dueSoon: [Bill] { store.due(within: 14) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 24) {
                    KittyView(size: 120)

                    VStack(spacing: 4) {
                        Text("Due in the next two weeks").font(.subheadline).foregroundStyle(.secondary)
                        Text(dueSoon.reduce(0) { $0 + $1.amount }.wholeCurrency)
                            .font(.system(size: 46, weight: .bold)).monospacedDigit()
                        Text("\(dueSoon.count) bills").font(.subheadline).foregroundStyle(.secondary)
                    }

                    if !store.overdue.isEmpty {
                        NavigationLink { BillsView(embedded: true) } label: {
                            HStack(spacing: 10) {
                                Image(systemName: "exclamationmark.circle.fill")
                                Text("\(store.overdue.count) overdue · \(store.overdue.reduce(0) { $0 + $1.amount }.currency)")
                                    .font(.body.weight(.semibold))
                                Spacer()
                                Image(systemName: "chevron.right").font(.footnote.weight(.semibold))
                            }
                            .foregroundStyle(Theme.alert)
                            .padding(14)
                            .background(Theme.alert.opacity(0.1), in: RoundedRectangle(cornerRadius: 12))
                        }
                        .buttonStyle(.plain)
                    }

                    Panel {
                        HStack {
                            Text("Next up").font(.headline)
                            Spacer()
                            NavigationLink("All bills") { BillsView(embedded: true) }.font(.subheadline)
                        }
                        ForEach(store.openBills.filter { !$0.isOverdue }.prefix(3)) { BillRow(bill: $0, compact: true) }
                    }

                    if let next = store.appointments.first {
                        Panel {
                            HStack {
                                Text("Next appointment").font(.headline)
                                Spacer()
                                NavigationLink("All") { AppointmentsView() }.font(.subheadline)
                            }
                            AppointmentRow(appointment: next)
                        }
                    }
                }
                .padding()
            }
            .background(Theme.background)
            .navigationTitle(Date.today.formatted(.dateTime.weekday(.wide).month(.wide).day()))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showSettings = true } label: { Image(systemName: "gearshape") }
                        .accessibilityLabel("Settings and email import")
                }
            }
            .sheet(isPresented: $showSettings) { EmailImportView() }
            .overlay {
                if store.bills.isEmpty {
                    ContentUnavailableView {
                        Label("No bills yet", systemImage: "envelope.open")
                    } description: {
                        Text("Connect Gmail to find bills, statements and appointments in your inbox.")
                    } actions: {
                        Button("Connect email") { showSettings = true }.buttonStyle(.borderedProminent)
                    }
                    .background(Theme.background)
                }
            }
        }
    }
}

struct AppointmentRow: View {
    var appointment: Appointment
    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(spacing: 0) {
                Text(appointment.date.formatted(.dateTime.month(.abbreviated))).font(.caption.weight(.semibold))
                Text(appointment.date.formatted(.dateTime.day())).font(.title3.bold())
            }
            .frame(width: 52, height: 52)
            .foregroundStyle(Color(uiColor: .systemBackground))
            .background(Color.primary, in: RoundedRectangle(cornerRadius: 10))
            VStack(alignment: .leading, spacing: 2) {
                Text(appointment.title).font(.body.weight(.semibold))
                Text(appointment.date.formatted(.dateTime.weekday(.abbreviated).hour().minute())).font(.subheadline).foregroundStyle(.secondary)
                Text(appointment.note).font(.subheadline).foregroundStyle(.secondary)
            }
        }
    }
}

struct AppointmentsView: View {
    @Environment(FinanceStore.self) private var store
    var body: some View {
        List(store.appointments) { AppointmentRow(appointment: $0).listRowBackground(Theme.panel) }
            .scrollContentBackground(.hidden)
            .background(Theme.background)
            .navigationTitle("Appointments")
    }
}

struct Figure: View {
    var value: String
    var label: String
    var alert = false
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(value).font(.title2.bold()).monospacedDigit().foregroundStyle(alert ? Theme.alert : .primary)
            Text(label).font(.footnote).foregroundStyle(.secondary)
        }
    }
}
