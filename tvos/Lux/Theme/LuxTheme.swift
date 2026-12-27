import SwiftUI

enum LuxTheme {
    static let background = Color(red: 0.05, green: 0.06, blue: 0.10)
    static let card = Color(red: 0.10, green: 0.12, blue: 0.18)
    static let cardAlt = Color(red: 0.13, green: 0.16, blue: 0.24)
    static let text = Color.white
    static let muted = Color.white.opacity(0.62)
    static let accent = Color(red: 0.91, green: 0.77, blue: 0.41)
    static let good = Color(red: 0.38, green: 0.82, blue: 0.55)
    static let warn = Color(red: 0.96, green: 0.70, blue: 0.28)
    static let bad = Color(red: 0.94, green: 0.38, blue: 0.38)
    static let border = Color.white.opacity(0.14)

    static func alertColor(_ level: String) -> Color {
        switch level {
        case "crit": return bad
        case "warn": return warn
        default: return good
        }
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

    static func bytes(_ value: Double) -> String {
        if value >= 1_000_000_000 { return String(format: "%.1f GB", value / 1_000_000_000) }
        if value >= 1_000_000 { return String(format: "%.1f MB", value / 1_000_000) }
        if value >= 1_000 { return String(format: "%.0f KB", value / 1_000) }
        return String(format: "%.0f B", value)
    }

    static func clock(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm:ss"
        return formatter.string(from: date)
    }
}
