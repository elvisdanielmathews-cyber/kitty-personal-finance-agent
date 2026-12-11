import SwiftUI
import UIKit

/// Neutral palette: off-white / charcoal with a slate blue accent and a muted red for alerts.
enum Theme {
    static let accent = Color(light: 0x3D5A73, dark: 0x93B1CC)
    static let alert = Color(light: 0xB3402A, dark: 0xF08A73)
    static let background = Color(light: 0xF4F3F0, dark: 0x111112)
    static let panel = Color(light: 0xFFFFFF, dark: 0x1C1C1E)
    static let track = Color(light: 0xE2E0DB, dark: 0x2E2E30)
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255)
    }

    init(light: UInt32, dark: UInt32) {
        self.init(UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat((hex >> 16) & 0xFF) / 255,
                           green: CGFloat((hex >> 8) & 0xFF) / 255,
                           blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
        })
    }
}

extension Double {
    var currency: String { formatted(.currency(code: "USD")) }
    var wholeCurrency: String { formatted(.currency(code: "USD").precision(.fractionLength(0))) }
}

extension Date {
    static var today: Date { Calendar.current.startOfDay(for: .now) }
    func adding(days: Int) -> Date { Calendar.current.date(byAdding: .day, value: days, to: self)! }
    var daysFromToday: Int { Calendar.current.dateComponents([.day], from: .today, to: Calendar.current.startOfDay(for: self)).day ?? 0 }
}

struct Panel<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.panel, in: RoundedRectangle(cornerRadius: 14))
    }
}

struct ProgressBar: View {
    var fraction: Double
    var hot: Bool = false
    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Theme.track)
                Capsule().fill(hot ? Theme.alert : Theme.accent)
                    .frame(width: geo.size.width * min(max(fraction, 0), 1))
            }
        }
        .frame(height: 10)
    }
}
