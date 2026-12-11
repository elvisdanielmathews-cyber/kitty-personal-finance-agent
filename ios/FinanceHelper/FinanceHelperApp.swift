import SwiftUI
import GoogleSignIn

@main
struct FinanceHelperApp: App {
    @State private var store = FinanceStore()
    @State private var gmail: GmailService
    @State private var mail: MailAccounts
    @State private var lock = AppLock()
    @Environment(\.scenePhase) private var scenePhase

    init() {
        let g = GmailService()
        _gmail = State(initialValue: g)
        _mail = State(initialValue: MailAccounts(gmail: g))
    }

    var body: some Scene {
        WindowGroup {
            ZStack {
                if lock.hasOnboarded {
                    MainTabs()
                        // Hide balances in the app switcher until unlocked.
                        .blur(radius: lock.needsUnlock ? 20 : 0)
                } else {
                    WelcomeView().transition(.opacity)
                }
                if lock.needsUnlock {
                    LockView().transition(.opacity)
                }
            }
            .animation(.easeInOut(duration: 0.2), value: lock.needsUnlock)
            .animation(.easeInOut(duration: 0.2), value: lock.hasOnboarded)
            .environment(store)
            .environment(gmail)
            .environment(mail)
            .environment(lock)
            .onOpenURL { _ = GIDSignIn.sharedInstance.handle($0) }
            .task { await gmail.restore() }
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { lock.lock() }
        }
    }
}

struct MainTabs: View {
    var body: some View {
        TabView {
            DashboardView()
                .tabItem { Label("Home", systemImage: "house") }
            BillsView()
                .tabItem { Label("Bills", systemImage: "list.bullet.rectangle") }
            CardsView()
                .tabItem { Label("Cards", systemImage: "creditcard") }
            InsightsView()
                .tabItem { Label("Insights", systemImage: "chart.bar") }
        }
        .tint(Theme.accent)
    }
}
