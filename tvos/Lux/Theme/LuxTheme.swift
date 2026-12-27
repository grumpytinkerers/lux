import SwiftUI

enum LuxTheme {
    static let background = Color(hex: "07080D")
    static let canvas = Color(hex: "070913")
    static let canvasAlt = Color(hex: "0B0F1E")
    static let card = Color(hex: "0E101A")
    static let cardRaised = Color(hex: "121524")
    static let cardAlt = Color(hex: "161C36")
    static let border = Color.white.opacity(0.08)
    static let hairline = Color(hex: "00F0FF").opacity(0.14)
    static let text = Color.white
    static let muted = Color.white.opacity(0.62)
    static let accent = Color(hex: "00F0FF")
    static let magenta = Color(hex: "FF2A85")
    static let violet = Color(hex: "A855F7")
    static let mint = Color(hex: "10F5A0")
    static let good = Color(hex: "10F5A0")
    static let warn = Color(hex: "FFB800")
    static let bad = Color(hex: "FF3366")
    static let sys = Color(hex: "A855F7")
    static let user = Color(hex: "00F0FF")
    static let iowait = Color(hex: "FFB800")
    static let steal = Color(hex: "FF2A85")
    static let upload = Color(hex: "10F5A0")
    static let download = Color(hex: "00F0FF")
    static let focusGlow = Color(hex: "00F0FF").opacity(0.38)

    static func alertColor(_ level: String) -> Color {
        switch level {
        case "crit": return bad
        case "warn": return warn
        default: return good
        }
    }

    static func gaugeColor(_ percent: Double?) -> Color {
        let value = percent ?? 0
        if value >= 85 { return bad }
        if value >= 65 { return warn }
        return mint
    }
}

extension Color {
    init(hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var value: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&value)
        self.init(
            red: Double((value >> 16) & 0xFF) / 255,
            green: Double((value >> 8) & 0xFF) / 255,
            blue: Double(value & 0xFF) / 255
        )
    }
}
