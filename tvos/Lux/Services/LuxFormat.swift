import Foundation

enum LuxFormat {
    static func percent(_ value: Double?, decimals: Int = 0) -> String {
        guard let value else { return "n/a" }
        let places = min(max(decimals, 0), 1)
        if places == 0 { return String(format: "%.0f%%", value) }
        return String(format: "%.1f%%", value)
    }

    static func percentFine(_ value: Double?) -> String {
        percent(value, decimals: 1)
    }

    static func mbps(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return compactDecimal(value) + " Mbps"
    }

    static func ping(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return compactDecimal(value) + " ms"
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
        let absValue = abs(value)
        if absValue >= 1_000_000_000_000 { return String(format: "%.1f TB", value / 1_000_000_000_000) }
        if absValue >= 1_000_000_000 { return String(format: "%.1f GB", value / 1_000_000_000) }
        if absValue >= 1_000_000 { return String(format: "%.1f MB", value / 1_000_000) }
        if absValue >= 1_000 { return String(format: "%.0f KB", value / 1_000) }
        return String(format: "%.0f B", value)
    }

    static func bps(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        let bits = value * 8
        if bits >= 1_000_000_000 { return compactDecimal(bits / 1_000_000_000) + " Gbps" }
        if bits >= 1_000_000 { return compactDecimal(bits / 1_000_000) + " Mbps" }
        if bits >= 1_000 { return compactDecimal(bits / 1_000) + " Kbps" }
        return String(format: "%.0f bps", bits)
    }

    static func rate(_ bytesPerSecond: Double?) -> String {
        guard let value = bytesPerSecond else { return "n/a" }
        let absValue = abs(value)
        if absValue >= 1_000_000_000 { return compactDecimal(value / 1_000_000_000) + " GB/s" }
        if absValue >= 1_000_000 { return compactDecimal(value / 1_000_000) + " MB/s" }
        if absValue >= 1_000 { return compactDecimal(value / 1_000) + " KB/s" }
        return String(format: "%.0f B/s", value)
    }

    static func temp(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return String(format: "%.0f°C", value)
    }

    static func load(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return String(format: "%.2f", value)
    }

    static func count(_ value: Int) -> String {
        compactCount(Double(value))
    }

    static func count(_ value: Double?) -> String {
        guard let value else { return "n/a" }
        return compactCount(value)
    }

    static func grouped(_ value: Int) -> String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .decimal
        formatter.maximumFractionDigits = 0
        return formatter.string(from: NSNumber(value: value)) ?? "\(value)"
    }

    static func clock(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm:ss"
        return formatter.string(from: date)
    }

    static func compactDecimal(_ value: Double) -> String {
        let rounded = (value * 10).rounded() / 10
        if abs(rounded - rounded.rounded()) < 0.05 {
            return String(format: "%.0f", rounded)
        }
        return String(format: "%.1f", rounded)
    }

    private static func compactCount(_ value: Double) -> String {
        let absValue = abs(value)
        if absValue >= 1_000_000 { return compactDecimal(value / 1_000_000) + "M" }
        if absValue >= 10_000 { return compactDecimal(value / 1_000) + "K" }
        if absValue >= 1_000 { return grouped(Int(value.rounded())) }
        if value == value.rounded() { return String(format: "%.0f", value) }
        return compactDecimal(value)
    }
}

typealias Formatters = LuxFormat
