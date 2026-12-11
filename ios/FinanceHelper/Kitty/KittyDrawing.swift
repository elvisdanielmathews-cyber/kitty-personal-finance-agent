import SwiftUI

/// Kitty, the app's mascot: a grey cat hugging a spinning gold coin.
/// Pure SwiftUI (no UIKit) so the same drawing also renders the app icon on a Mac.
enum KittyDrawing {
    static let fur = Color(red: 0.64, green: 0.655, blue: 0.68)
    static let furDark = Color(red: 0.49, green: 0.51, blue: 0.54)
    static let belly = Color(red: 0.953, green: 0.925, blue: 0.886)
    static let pink = Color(red: 0.91, green: 0.64, blue: 0.63)
    static let ink = Color(red: 0.17, green: 0.17, blue: 0.18)
    static let gold = Color(red: 0.89, green: 0.70, blue: 0.255)
    static let goldDark = Color(red: 0.725, green: 0.54, blue: 0.118)
    static let collar = Color(red: 0.24, green: 0.353, blue: 0.45)

    /// Draws in a 200 x 200 space. `t` is time in seconds; pass 0 for a still pose.
    static func draw(_ c: inout GraphicsContext, t: Double, coins: Bool, shadow: Bool = true) {
        let bob = sin(t * 2.2) * 2
        let phase = t.truncatingRemainder(dividingBy: 3.6)
        let blink: CGFloat = (t > 0 && phase < 0.12) ? 0.12 : 1
        let tailAngle = sin(t * 1.8) * 0.35
        let flip = t == 0 ? 1 : cos(t * 1.4)

        if shadow {
            c.fill(Path(ellipseIn: CGRect(x: 55, y: 180, width: 90, height: 12)), with: .color(.black.opacity(0.10)))
        }

        // Floating coins drift up beside the cat.
        if coins {
            let xs: [Double] = [30, 164, 176]
            for i in 0..<3 {
                let p = (t * 0.35 + Double(i) / 3).truncatingRemainder(dividingBy: 1)
                let x = xs[i] + sin(p * 6 + Double(i)) * 4
                let y = 80 - p * 70
                let o = sin(p * .pi)
                let r = CGRect(x: x - 7, y: y - 7, width: 14, height: 14)
                c.fill(Path(ellipseIn: r), with: .color(goldDark.opacity(o)))
                c.fill(Path(ellipseIn: r.insetBy(dx: 2, dy: 2)), with: .color(gold.opacity(o)))
            }
        }

        var g = c
        g.translateBy(x: 0, y: bob)

        // Tail
        var tc = g
        tc.translateBy(x: 136, y: 160)
        tc.rotate(by: .radians(tailAngle))
        var tail = Path()
        tail.move(to: .zero)
        tail.addCurve(to: CGPoint(x: 38, y: -50), control1: CGPoint(x: 42, y: 8), control2: CGPoint(x: 10, y: -40))
        tc.stroke(tail, with: .color(fur), style: StrokeStyle(lineWidth: 13, lineCap: .round))
        tc.fill(Path(ellipseIn: CGRect(x: 31, y: -57, width: 14, height: 14)), with: .color(furDark))

        // Body, belly, feet
        g.fill(Path(ellipseIn: CGRect(x: 52, y: 100, width: 96, height: 84)), with: .color(fur))
        g.fill(Path(ellipseIn: CGRect(x: 72, y: 118, width: 56, height: 60)), with: .color(belly))
        for x in [64.0, 112.0] {
            g.fill(Path(ellipseIn: CGRect(x: x, y: 172, width: 24, height: 13)), with: .color(belly))
        }

        // Ears
        func tri(_ a: CGPoint, _ b: CGPoint, _ d: CGPoint) -> Path {
            var p = Path(); p.move(to: a); p.addLine(to: b); p.addLine(to: d); p.closeSubpath(); return p
        }
        g.fill(tri(CGPoint(x: 60, y: 64), CGPoint(x: 68, y: 22), CGPoint(x: 96, y: 46)), with: .color(fur))
        g.fill(tri(CGPoint(x: 140, y: 64), CGPoint(x: 132, y: 22), CGPoint(x: 104, y: 46)), with: .color(fur))
        g.fill(tri(CGPoint(x: 68, y: 56), CGPoint(x: 72, y: 32), CGPoint(x: 88, y: 46)), with: .color(pink))
        g.fill(tri(CGPoint(x: 132, y: 56), CGPoint(x: 128, y: 32), CGPoint(x: 112, y: 46)), with: .color(pink))

        // Head
        g.fill(Path(ellipseIn: CGRect(x: 56, y: 36, width: 88, height: 78)), with: .color(fur))
        var stripes = Path()
        stripes.move(to: CGPoint(x: 100, y: 41)); stripes.addLine(to: CGPoint(x: 100, y: 53))
        stripes.move(to: CGPoint(x: 90, y: 43)); stripes.addLine(to: CGPoint(x: 92, y: 52))
        stripes.move(to: CGPoint(x: 110, y: 43)); stripes.addLine(to: CGPoint(x: 108, y: 52))
        g.stroke(stripes, with: .color(furDark), style: StrokeStyle(lineWidth: 3, lineCap: .round))

        // Cheeks and muzzle
        g.fill(Path(ellipseIn: CGRect(x: 66, y: 82, width: 14, height: 8)), with: .color(pink.opacity(0.45)))
        g.fill(Path(ellipseIn: CGRect(x: 120, y: 82, width: 14, height: 8)), with: .color(pink.opacity(0.45)))
        g.fill(Path(ellipseIn: CGRect(x: 82, y: 80, width: 19, height: 15)), with: .color(belly))
        g.fill(Path(ellipseIn: CGRect(x: 99, y: 80, width: 19, height: 15)), with: .color(belly))

        // Eyes (blink by squashing)
        for x in [84.0, 116.0] {
            let h = 14 * blink
            g.fill(Path(ellipseIn: CGRect(x: x - 5.5, y: 70 - h / 2, width: 11, height: h)), with: .color(ink))
            if blink > 0.5 {
                g.fill(Path(ellipseIn: CGRect(x: x - 2.5, y: 65, width: 4, height: 4)), with: .color(.white))
            }
        }

        // Nose, mouth, whiskers
        g.fill(tri(CGPoint(x: 95.5, y: 80), CGPoint(x: 104.5, y: 80), CGPoint(x: 100, y: 85)), with: .color(pink))
        var mouth = Path()
        mouth.move(to: CGPoint(x: 100, y: 85)); mouth.addQuadCurve(to: CGPoint(x: 93, y: 89), control: CGPoint(x: 98, y: 90))
        mouth.move(to: CGPoint(x: 100, y: 85)); mouth.addQuadCurve(to: CGPoint(x: 107, y: 89), control: CGPoint(x: 102, y: 90))
        g.stroke(mouth, with: .color(ink), style: StrokeStyle(lineWidth: 1.6, lineCap: .round))
        var wh = Path()
        for (y1, y2) in [(84.0, 80.0), (88.0, 90.0)] {
            wh.move(to: CGPoint(x: 80, y: y1)); wh.addLine(to: CGPoint(x: 54, y: y2))
            wh.move(to: CGPoint(x: 120, y: y1)); wh.addLine(to: CGPoint(x: 146, y: y2))
        }
        g.stroke(wh, with: .color(ink.opacity(0.45)), style: StrokeStyle(lineWidth: 1.2, lineCap: .round))

        // Collar with tag
        g.fill(Path(roundedRect: CGRect(x: 70, y: 106, width: 60, height: 8), cornerRadius: 4), with: .color(collar))

        // Spinning coin held in front
        let a = max(abs(flip), 0.12)
        let w = 42 * a
        let coin = CGRect(x: 100 - w / 2, y: 120, width: w, height: 42)
        g.fill(Path(ellipseIn: coin), with: .color(goldDark))
        g.fill(Path(ellipseIn: coin.insetBy(dx: max(3 * a, 1), dy: 3)), with: .color(gold))
        if abs(flip) > 0.35 {
            var cc = g
            cc.translateBy(x: 100, y: 141)
            cc.scaleBy(x: flip, y: 1)
            cc.draw(Text("$").font(.system(size: 24, weight: .heavy, design: .rounded)).foregroundColor(goldDark), at: .zero)
        }

        // Paws hugging the coin
        g.fill(Path(ellipseIn: CGRect(x: 72, y: 134, width: 20, height: 15)), with: .color(fur))
        g.fill(Path(ellipseIn: CGRect(x: 108, y: 134, width: 20, height: 15)), with: .color(fur))
    }
}

/// Animated Kitty. Stays still when Reduce Motion is on.
struct KittyView: View {
    var size: CGFloat = 160
    var coins = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: nil, paused: reduceMotion)) { timeline in
            let t = reduceMotion ? 0 : timeline.date.timeIntervalSinceReferenceDate
            Canvas { ctx, sz in
                let s = min(sz.width, sz.height) / 200
                ctx.scaleBy(x: s, y: s)
                KittyDrawing.draw(&ctx, t: t, coins: coins)
            }
        }
        .frame(width: size, height: size)
        .accessibilityElement()
        .accessibilityLabel("Kitty the cat, holding a gold coin")
    }
}
