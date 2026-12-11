import SwiftUI

/// Connect Gmail, scan for bills and appointments, review what was found, then add it.
struct EmailImportView: View {
    @Environment(FinanceStore.self) private var store
    @Environment(MailAccounts.self) private var mail
    @Environment(CloudSync.self) private var cloud
    @Environment(AppLock.self) private var lock
    @Environment(\.dismiss) private var dismiss
    @State private var found: [ExtractedItem] = []
    @State private var selected: Set<String> = []
    @State private var scanned = false
    @State private var days = 90
    @State private var imapPreset: IMAPPreset?

    var body: some View {
        @Bindable var store = store
        NavigationStack {
            List {
                Section {
                    ForEach(mail.allAccounts) { a in
                        HStack {
                            Image(systemName: "envelope").foregroundStyle(Theme.accent)
                            VStack(alignment: .leading) {
                                Text(a.address).lineLimit(1)
                                Text(a.provider).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        .swipeActions { Button("Remove", role: .destructive) { mail.remove(a) } }
                    }
                    Menu {
                        Button("Gmail") { Task { await mail.addGmail() } }
                        Button("Outlook, Hotmail or Live") { Task { await mail.addOutlook() } }
                        ForEach(IMAPPreset.all.filter { !$0.name.hasPrefix("Gmail") }) { p in
                            Button(p.name == "Other" ? "Other email (IMAP)" : p.name) { imapPreset = p }
                        }
                    } label: {
                        Label("Add email account", systemImage: "plus.circle")
                    }
                    if !mail.allAccounts.isEmpty {
                        Picker("Look back", selection: $days) {
                            Text("30 days").tag(30); Text("90 days").tag(90); Text("1 year").tag(365)
                        }
                        Button {
                            Task {
                                found = await mail.scanAll(days: days, skip: store.seenEmailIDs)
                                selected = Set(found.filter { $0.kind == .appointment || $0.date != nil }.map(\.id))
                                scanned = true
                            }
                        } label: {
                            HStack {
                                Text(mail.isScanning ? (mail.progress.isEmpty ? "Scanning" : mail.progress) : "Scan all inboxes for bills")
                                if mail.isScanning { Spacer(); ProgressView() }
                            }
                        }
                        .disabled(mail.isScanning)
                    }
                } header: { Text("Email accounts") } footer: {
                    Text("Read-only. Kitty looks for bills, statements, insurance notices and appointments, and never sends, changes or deletes mail. Mail is read on your phone; passwords stay in your iPhone's Keychain.")
                }

                if scanned {
                    Section {
                        if found.isEmpty {
                            Text("No new bills or appointments found.").foregroundStyle(.secondary)
                        }
                        ForEach($found) { $item in
                            FoundRow(item: $item, on: selected.contains(item.id)) {
                                if selected.contains(item.id) { selected.remove(item.id) } else { selected.insert(item.id) }
                            }
                        }
                    } header: { Text("Found \(found.count)") } footer: {
                        if !found.isEmpty { Text("Check the name, amount and date, then add the ones you want. Items without a due date are unticked.") }
                    }
                }

                Section {
                    if !CloudSync.isConfigured {
                        Text("Server not set up yet").foregroundStyle(.secondary)
                    } else if let e = cloud.userEmail {
                        LabeledContent("Signed in", value: e)
                        if let t = cloud.lastSync {
                            LabeledContent("Last synced", value: t.formatted(date: .omitted, time: .shortened))
                        }
                    } else {
                        Text("Sign in with Google to back up your bills and use Kitty on more than one device.")
                            .foregroundStyle(.secondary)
                    }
                    if let e = cloud.errorMessage { Text(e).font(.footnote).foregroundStyle(Theme.alert) }
                } header: { Text("Kitty account") }

                Section("Security") {
                    @Bindable var lock = lock
                    Toggle("Lock with \(lock.methodName)", isOn: $lock.lockEnabled)
                }

                Section {
                    Toggle("Show sample data", isOn: $store.showSampleData)
                    if !store.importedBills.isEmpty || !store.importedAppointments.isEmpty {
                        Button("Remove everything imported from email", role: .destructive) { store.clearImported() }
                    }
                }
            }
            .navigationTitle("Settings")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add \(selected.count)") { add() }.disabled(selected.isEmpty)
                }
            }
            .alert("Email", isPresented: Binding(get: { mail.errorMessage != nil }, set: { if !$0 { mail.errorMessage = nil } })) {
                Button("OK", role: .cancel) {}
            } message: { Text(mail.errorMessage ?? "") }
            .sheet(item: $imapPreset) { AddIMAPAccountView(preset: $0) }
        }
    }

    private func add() {
        let chosen = found.filter { selected.contains($0.id) }
        let bills = chosen.filter { $0.kind == .bill }.map {
            Bill(name: $0.name, category: $0.category, amount: $0.amount ?? 0, dueDate: $0.date ?? .today,
                 autopay: $0.autopay, source: "Email: " + $0.from, emailID: $0.emailID)
        }
        let appts = chosen.filter { $0.kind == .appointment }.map {
            Appointment(title: $0.name, date: $0.date ?? .today, note: "From email: " + $0.subject, emailID: $0.emailID)
        }
        store.importFromEmail(bills: bills, appointments: appts, seen: found.map(\.emailID))
        found.removeAll { selected.contains($0.id) }
        selected = []
        if found.isEmpty { dismiss() }
    }
}

private struct FoundRow: View {
    @Binding var item: ExtractedItem
    var on: Bool
    var toggle: () -> Void
    @State private var editing = false

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Button(action: toggle) {
                Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.title2)
                    .foregroundStyle(on ? Theme.accent : .secondary)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(on ? "Don't add" : "Add")
            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text(item.name).font(.body.weight(.semibold)).lineLimit(1)
                    Spacer()
                    if let a = item.amount { Text(a.currency).font(.body.weight(.bold)).monospacedDigit() }
                }
                Text(item.kind == .appointment ? "Appointment" : item.category.rawValue)
                    .font(.subheadline).foregroundStyle(Theme.accent)
                Text(item.date.map { "\(item.kind == .bill ? "Due " : "")\($0.formatted(date: .abbreviated, time: item.kind == .bill ? .omitted : .shortened))" } ?? "No due date found")
                    .font(.subheadline).foregroundStyle(item.date == nil ? Theme.alert : .secondary)
                Text(item.subject).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                Button("Edit") { editing = true }.font(.subheadline)
            }
        }
        .sheet(isPresented: $editing) { EditFound(item: $item) }
    }
}

private struct EditFound: View {
    @Binding var item: ExtractedItem
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $item.name)
                if item.kind == .bill {
                    Picker("Category", selection: $item.category) {
                        ForEach(BillCategory.allCases) { Text($0.rawValue).tag($0) }
                    }
                    TextField("Amount", value: Binding(get: { item.amount ?? 0 }, set: { item.amount = $0 }), format: .number)
                        .keyboardType(.decimalPad)
                    Toggle("Autopay", isOn: $item.autopay)
                }
                DatePicker(item.kind == .bill ? "Due date" : "Date",
                           selection: Binding(get: { item.date ?? .today }, set: { item.date = $0 }),
                           displayedComponents: item.kind == .bill ? [.date] : [.date, .hourAndMinute])
                Section("From the email") { Text(item.subject); Text(item.from).foregroundStyle(.secondary) }
            }
            .navigationTitle("Edit")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}
