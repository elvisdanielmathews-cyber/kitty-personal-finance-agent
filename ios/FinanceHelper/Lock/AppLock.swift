import Foundation
import LocalAuthentication
import Observation

/// Keeps the app locked behind Face ID / Touch ID, falling back to the phone's passcode.
/// Nothing is stored on a server: the phone itself checks who you are.
@MainActor
@Observable
final class AppLock {
    var hasOnboarded: Bool = UserDefaults.standard.bool(forKey: "hasOnboarded") {
        didSet { UserDefaults.standard.set(hasOnboarded, forKey: "hasOnboarded") }
    }
    var lockEnabled: Bool = UserDefaults.standard.object(forKey: "lockEnabled") as? Bool ?? true {
        didSet { UserDefaults.standard.set(lockEnabled, forKey: "lockEnabled") }
    }
    private(set) var isUnlocked = false
    private(set) var isAuthenticating = false
    var message: String?

    var needsUnlock: Bool { hasOnboarded && lockEnabled && !isUnlocked }

    enum Method { case faceID, touchID, opticID, passcode, none }

    var method: Method {
        let ctx = LAContext()
        var err: NSError?
        if ctx.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &err) {
            switch ctx.biometryType {
            case .faceID: return .faceID
            case .touchID: return .touchID
            case .opticID: return .opticID
            default: return .passcode
            }
        }
        return ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) ? .passcode : .none
    }

    var methodName: String {
        switch method {
        case .faceID: "Face ID"
        case .touchID: "Touch ID"
        case .opticID: "Optic ID"
        case .passcode, .none: "Passcode"
        }
    }

    var methodSymbol: String {
        switch method {
        case .faceID: "faceid"
        case .touchID: "touchid"
        case .opticID: "opticid"
        case .passcode, .none: "lock"
        }
    }

    func unlock() async {
        guard !isAuthenticating else { return }
        message = nil
        // A phone with no passcode can't protect anything; let the person in and say so.
        if method == .none {
            isUnlocked = true
            return
        }
        isAuthenticating = true
        defer { isAuthenticating = false }
        let ctx = LAContext()
        ctx.localizedCancelTitle = "Not now"
        do {
            isUnlocked = try await ctx.evaluatePolicy(.deviceOwnerAuthentication,
                                                      localizedReason: "Unlock your bills and accounts")
        } catch let error as LAError where error.code == .userCancel || error.code == .appCancel || error.code == .systemCancel {
            message = nil
        } catch {
            message = "Couldn't unlock. Try again."
        }
    }

    func finishOnboarding(requireLock: Bool) {
        lockEnabled = requireLock
        hasOnboarded = true
        isUnlocked = true
    }

    func lock() {
        if lockEnabled { isUnlocked = false }
    }
}
