import SwiftUI

struct StatusOverviewView: View {
    @EnvironmentObject private var store: WallboardStore
    @Binding var selectedHost: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Host Overview")
                    .font(.system(size: 30, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text(store.payload.alerts.message)
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(LuxTheme.alertColor(store.payload.alerts.level))
            }
            GeometryReader { geo in
                let gap: CGFloat = 16
                let stripHeight: CGFloat = 78
                let gridHeight = geo.size.height - stripHeight - gap
                let width = (geo.size.width - gap) / 2
                let height = (gridHeight - gap) / 2
                VStack(spacing: gap) {
                    HStack(spacing: gap) {
                        hostCard("odin", width: width, height: height)
                        hostCard("heimdall", width: width, height: height)
                    }
                    HStack(spacing: gap) {
                        hostCard("loki", width: width, height: height)
                        hostCard("valhal", width: width, height: height)
                    }
                    storageStrip
                        .frame(height: stripHeight)
                }
            }
        }
    }

    private func hostCard(_ name: String, width: CGFloat, height: CGFloat) -> some View {
        let host = store.payload.hosts.first(where: { $0.host == name })
        return Button {
            selectedHost = name
        } label: {
            HostOverviewCard(name: name, host: host, payload: store.payload)
        }
        .buttonStyle(WallboardCardStyle())
        .frame(width: width, height: height)
    }

    private var storageStrip: some View {
        HStack(spacing: 18) {
            stripTile(
                title: "RAID5 md0",
                value: "\(store.payload.storage.raidLevel.uppercased())  \(store.payload.storage.raidState)  \(Formatters.percent(store.payload.storage.usedPercent))",
                symbol: "externaldrive",
                tint: store.payload.storage.failedDisks == 0 ? LuxTheme.good : LuxTheme.bad
            )
            stripTile(
                title: "SMART",
                value: store.payload.storage.smartErrorCount == 0 ? "ok  \(store.payload.storage.smart.count) disks" : "\(store.payload.storage.smartErrorCount) errors",
                symbol: "checkmark.shield",
                tint: store.payload.storage.smartErrorCount == 0 ? LuxTheme.good : LuxTheme.bad
            )
            stripTile(
                title: "xyOps",
                value: xyopsLabel,
                symbol: "bell.badge",
                tint: store.payload.xyops.activeCount == 0 ? LuxTheme.good : LuxTheme.warn
            )
            stripTile(
                title: "Capacity",
                value: "\(Formatters.tb(store.payload.storage.usedTb)) / \(Formatters.tb(store.payload.storage.totalTb))",
                symbol: "chart.bar.fill",
                tint: LuxTheme.gaugeColor(store.payload.storage.usedPercent)
            )
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(LuxTheme.card)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(LuxTheme.border, lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private var xyopsLabel: String {
        if store.payload.xyops.activeCount == 0 { return "clear" }
        if let first = store.payload.xyops.alerts.first(where: \.active) {
            return "\(store.payload.xyops.activeCount) alerts  \(first.title)"
        }
        return "\(store.payload.xyops.activeCount) alerts"
    }

    private func stripTile(title: String, value: String, symbol: String, tint: Color) -> some View {
        HStack(spacing: 10) {
            Image(systemName: symbol)
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(tint)
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
                Text(value)
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(LuxTheme.text)
                    .lineLimit(1)
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct HostOverviewCard: View {
    let name: String
    let host: HostInfo?
    let payload: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                Text(name)
                    .font(.system(size: 32, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text(Formatters.temp(host?.tempC))
                    .font(.system(size: 20, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
                Text(Formatters.uptime(name == "valhal" ? (payload.uptime.seconds ?? host?.uptimeSeconds) : host?.uptimeSeconds))
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
            }
            HStack(alignment: .center, spacing: 28) {
                RingGauge(percent: host?.cpuPercent, label: "CPU", size: 118, line: 12)
                RingGauge(percent: host?.memPercent, label: "Mem", size: 118, line: 12)
                VStack(alignment: .leading, spacing: 14) {
                    MetricColumn(
                        title: "upload",
                        value: Formatters.bps(host?.network?.txBps ?? (name == "valhal" ? payload.wan.txBps : nil)),
                        color: LuxTheme.good,
                        valueSize: 26
                    )
                    MetricColumn(
                        title: "download",
                        value: Formatters.bps(host?.network?.rxBps ?? (name == "valhal" ? payload.wan.rxBps : nil)),
                        color: LuxTheme.good,
                        valueSize: 26
                    )
                }
                VStack(alignment: .leading, spacing: 14) {
                    MetricColumn(title: "Read", value: Formatters.bps(host?.diskIo?.readBps), color: LuxTheme.good, valueSize: 26)
                    MetricColumn(title: "Write", value: Formatters.bps(host?.diskIo?.writeBps), color: LuxTheme.good, valueSize: 26)
                }
                Spacer(minLength: 0)
            }
            Spacer(minLength: 0)
        }
    }
}
