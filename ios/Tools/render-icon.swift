// Renders Kitty as the 1024px app icon on a Mac:
//   cat FinanceHelper/Kitty/KittyDrawing.swift Tools/render-icon.swift > /tmp/icon.swift
//   swift /tmp/icon.swift FinanceHelper/Assets.xcassets/AppIcon.appiconset/AppIcon.png
import AppKit

struct IconView: View {
    var body: some View {
        ZStack {
            Color(red: 0.957, green: 0.953, blue: 0.941)
            Canvas { ctx, sz in
                let s = sz.width / 200 * 0.86
                ctx.translateBy(x: sz.width * 0.07, y: sz.height * 0.08)
                ctx.scaleBy(x: s, y: s)
                KittyDrawing.draw(&ctx, t: 0, coins: false, shadow: false)
            }
        }
        .frame(width: 1024, height: 1024)
    }
}

let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "AppIcon.png"
MainActor.assumeIsolated {
    let renderer = ImageRenderer(content: IconView())
    renderer.scale = 1
    guard let cg = renderer.cgImage else { fatalError("Render failed") }
    let rep = NSBitmapImageRep(cgImage: cg)
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
    print("Wrote \(out)")
}
