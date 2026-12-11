import SwiftUI

/// App mark shared by the welcome and lock screens.
struct AppMark: View {
    var size: CGFloat = 76
    var body: some View {
        RoundedRectangle(cornerRadius: size * 0.26, style: .continuous)
            .fill(Theme.accent)
            .frame(width: size, height: size)
            .overlay {
                Image(systemName: "dollarsign")
                    .font(.system(size: size * 0.46, weight: .semibold))
                    .foregroundStyle(Theme.panel)
            }
            .shadow(color: .black.opacity(0.08), radius: 10, y: 4)
            .accessibilityHidden(true)
    }
}

/// Shown whenever the app opens or comes back from the background.
struct LockView: View {
    @Environment(AppLock.self) private var lock

    var body: some View {
        VStack(spacing: 0) {
            Spacer()
            KittyView(size: 180)
            Text("Kitty").font(.system(size: 34, weight: .bold)).padding(.top, 8)
            Text("Your bills and accounts are locked.")
                .foregroundStyle(.secondary).padding(.top, 6)
            Spacer()
            if let m = lock.message {
                Text(m).font(.subheadline).foregroundStyle(Theme.alert).padding(.bottom, 12)
            }
            Button { Task { await lock.unlock() } } label: {
                Label("Unlock with \(lock.methodName)", systemImage: lock.methodSymbol)
                    .font(.body.weight(.semibold))
                    .frame(maxWidth: .infinity, minHeight: 52)
            }
            .buttonStyle(.borderedProminent)
            .tint(Theme.accent)
            .disabled(lock.isAuthenticating)
            Text("Checked by your iPhone. Nothing leaves this device.")
                .font(.footnote).foregroundStyle(.secondary).padding(.top, 12)
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.background.ignoresSafeArea())
        .task { await lock.unlock() }
    }
}

/// First-launch welcome: the cat, one line, two ways in. The lock is on by default (change it in Settings).
struct WelcomeView: View {
    @Environment(AppLock.self) private var lock
    @Environment(GmailService.self) private var gmail

    var body: some View {
        VStack(spacing: 0) {
            Spacer()
            KittyView(size: 190)
            Text("Kitty").font(.system(size: 40, weight: .bold)).padding(.top, 4)
            Text("Your bills, cards and spending in one calm place.")
                .font(.title3).foregroundStyle(.secondary).multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 6)
            Spacer()

            Button {
                Task {
                    await gmail.signIn()
                    if gmail.signedInEmail != nil { lock.finishOnboarding(requireLock: true) }
                }
            } label: {
                HStack(spacing: 10) {
                    Text("G").font(.system(size: 20, weight: .bold, design: .rounded)).foregroundStyle(Theme.accent)
                    Text("Continue with Google").font(.body.weight(.semibold))
                }
                .frame(maxWidth: .infinity, minHeight: 52)
                .foregroundStyle(.primary)
                .background(Theme.panel, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Theme.track))
            }
            .buttonStyle(.plain)
            .disabled(gmail.isWorking)

            Button("Skip for now") {
                Task {
                    await lock.unlock()
                    if lock.isUnlocked { lock.finishOnboarding(requireLock: true) }
                }
            }
            .font(.subheadline.weight(.medium))
            .tint(Theme.accent)
            .frame(maxWidth: .infinity, minHeight: 44)
            .padding(.top, 6)

            if let m = gmail.errorMessage ?? lock.message {
                Text(m).font(.footnote).foregroundStyle(Theme.alert).multilineTextAlignment(.center).padding(.top, 4)
            }
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.background.ignoresSafeArea())
    }
}
