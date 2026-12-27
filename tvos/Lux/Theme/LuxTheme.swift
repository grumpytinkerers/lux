import SwiftUI

enum LuxTheme {
    static let background = Color(hex: "121214")
    static let card = Color(hex: "1E1E22")
    static let cardAlt = Color(hex: "2C2C30")
    static let border = Color(hex: "2C2C30")
    static let text = Color.white
    static let muted = Color.white.opacity(0.62)
    static let accent = Color(hex: "FF453A")
    static let good = Color(hex: "34C759")
    static let warn = Color(hex: "FFD60A")
    static let bad = Color(hex: "FF453A")
    static let sys = Color(hex: "FF453A")
    static let user = Color(hex: "34C759")
    static let iowait = Color(hex: "BF5AF2")
    static let steal = Color(hex: "FFD60A")
    static let upload = Color(hex: "FF9F0A")
    static let download = Color(hex: "34C759")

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
        return good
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

enum Formatters {
    static func mbps(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return String(format: "%.1f Mbps", value)
    }

    static func ping(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return String(format: "%.1f ms", value)
    }

    static func percent(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return String(format: "%.0f%%", value)
    }

    static func percent1(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return String(format: "%.1f%%", value)
    }

    static func tb(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return String(format: "%.1f TB", value)
    }

    static func uptime(_ seconds: Double?) -> String {
        guard let seconds, seconds > 0 else { return "n/a" }
        let total = Int(seconds)
        let days = total / 86400
        let hours = (total % 86400) / 3600
        if days > 0 { return "\(days)d \(hours)h" }
        let minutes = (total % 3600) / 60
        return "\(hours)h \(minutes)m"
    }

    static func bytes(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        if value >= 1_000_000_000_000 { return String(format: "%.1f TB", value / 1_000_000_000_000) }
        if value >= 1_000_000_000 { return String(format: "%.1f GB", value / 1_000_000_000) }
        if value >= 1_000_000 { return String(format: "%.1f MB", value / 1_000_000) }
        if value >= 1_000 { return String(format: "%.0f KB", value / 1_000) }
        return String(format: "%.0f B", value)
    }

    static func bps(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        let bits = value * 8
        if bits >= 1_000_000_000 { return String(format: "%.1f Gbps", bits / 1_000_000_000) }
        if bits >= 1_000_000 { return String(format: "%.1f Mbps", bits / 1_000_000) }
        if bits >= 1_000 { return String(format: "%.0f Kbps", bits / 1_000) }
        return String(format: "%.0f bps", bits)
    }

    static func temp(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return String(format: "%.0f C", value)
    }

    static func clock(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm:ss"
        return formatter.string(from: date)
    }
}
