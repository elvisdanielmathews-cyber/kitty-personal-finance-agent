import SwiftUI

/// Add a Yahoo, iCloud, AOL or other IMAP mailbox with an app password.
struct AddIMAPAccountView: View {
    let preset: IMAPPreset
    @Environment(MailAccounts.self) private var mail
    @Environment(\.dismiss) private var dismiss
    @State private var address = ""
    @State private var password = ""
    @State private var host = ""
    @State private var checking = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Email address", text: $address)
                        .textContentType(.emailAddress).keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                    SecureField("App password", text: $password).textContentType(.password)
                    if preset.host.isEmpty {
                        TextField("IMAP server, e.g. imap.example.com", text: $host)
                            .textInputAutocapitalization(.never).autocorrectionDisabled()
                    }
                } footer: {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Use an app password, not your normal password. Create one at: \(preset.appPasswordHelp).")
                        if let url = URL(string: preset.helpURL), !preset.helpURL.isEmpty {
                            Link("Open \(preset.name) security settings", destination: url)
                        }
                        Text("Kitty only reads your inbox. The password is saved in your iPhone's Keychain.")
                    }
                }
                if let e = mail.errorMessage {
                    Text(e).foregroundStyle(Theme.alert).font(.subheadline)
                }
            }
            .navigationTitle(preset.name == "Other" ? "Other email" : preset.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if checking { ProgressView() } else {
                        Button("Add") {
                            checking = true
                            Task {
                                let server = preset.host.isEmpty ? host.trimmingCharacters(in: .whitespaces) : preset.host
                                let ok = await mail.addIMAP(provider: preset.name, host: server,
                                                            address: address.trimmingCharacters(in: .whitespaces),
                                                            password: password.replacingOccurrences(of: " ", with: ""))
                                checking = false
                                if ok { dismiss() }
                            }
                        }
                        .disabled(address.isEmpty || password.isEmpty || (preset.host.isEmpty && host.isEmpty))
                    }
                }
            }
        }
    }
}
