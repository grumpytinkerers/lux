import Combine
import SwiftUI

struct TopBarView: View {
    let wanIp: String
    let vpnIp: String
    let alerts: AlertSummary
    let demo: Bool
    let onSettings: () -> Void
    @State private var now = Date()

    var body: some View {
        HStack(spacing: 18) {
            Text("LUX")
                .font(.system(size: 42, weight: .heavy, design: .rounded))
                .foregroundStyle(LuxTheme.accent)
            IpPill(title: "WAN", value: wanIp)
            IpPill(title: "VPN", value: vpnIp)
            HStack(spacing: 8) {
                Circle()
                    .fill(LuxTheme.alertColor(alerts.level))
                    .frame(width: 14, height: 14)
                Text(alerts.message)
                    .font(.system(size: 22, weight: .semibold))
                    .foregroundStyle(LuxTheme.text)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .background(LuxTheme.card)
            .clipShape(Capsule())
            if demo {
                Text("DEMO")
                    .font(.system(size: 18, weight: .bold))
                    .foregroundStyle(LuxTheme.background)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(LuxTheme.accent)
                    .clipShape(Capsule())
            }
            Spacer()
            Text(Formatters.clock(now))
                .font(.system(size: 34, weight: .semibold, design: .monospaced))
                .foregroundStyle(LuxTheme.text)
            Button("Settings", action: onSettings)
                .buttonStyle(PillButtonStyle())
        }
        .onReceive(Timer.publish(every: 1, on: .main, in: .common).autoconnect()) { value in
            now = value
        }
    }
}

struct IpPill: View {
    let title: String
    let value: String
    @Environment(\.isFocused) private var focused

    var body: some View {
        Button(action: {}) {
            HStack(spacing: 8) {
                Text(title)
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(LuxTheme.muted)
                Text(value.isEmpty ? "n/a" : value)
                    .font(.system(size: 22, weight: .semibold, design: .monospaced))
                    .foregroundStyle(LuxTheme.text)
                    .blur(radius: focused ? 0 : 6)
            }
        }
        .buttonStyle(PillButtonStyle())
    }
}
