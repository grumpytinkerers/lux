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
                let stripHeight: CGFloat = 86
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
                value: "\(store.payload.storage.raidLevel.uppercased())  \(store.payload.storage.raidState)  \(LuxFormat.percent(store.payload.storage.usedPercent))",
                symbol: "externaldrive",
                tint: store.payload.storage.failedDisks == 0 ? LuxTheme.mint : LuxTheme.bad
            )
            stripTile(
                title: "SMART",
                value: store.payload.storage.smartErrorCount == 0 ? "ok  \(store.payload.storage.smart.count) disks" : "\(store.payload.storage.smartErrorCount) errors",
                symbol: "checkmark.shield",
                tint: store.payload.storage.smartErrorCount == 0 ? LuxTheme.mint : LuxTheme.bad
            )
            stripTile(
                title: "xyOps",
                value: xyopsLabel,
                symbol: "bell.badge",
                tint: store.payload.xyops.activeCount == 0 ? LuxTheme.mint : LuxTheme.warn
            )
            stripTile(
                title: "Capacity",
                value: "\(LuxFormat.tb(store.payload.storage.usedTb)) / \(LuxFormat.tb(store.payload.storage.totalTb))",
                symbol: "chart.bar.fill",
                tint: LuxTheme.gaugeColor(store.payload.storage.usedPercent)
            )
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 12)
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
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center, spacing: 12) {
                Text(name)
                    .font(.system(size: 30, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                StatusPill(text: host?.online == false ? "Down" : "Active", tint: host?.online == false ? LuxTheme.bad : LuxTheme.mint)
                Spacer()
                Text(LuxFormat.temp(host?.tempC))
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
                Text(LuxFormat.uptime(name == "valhal" ? (payload.uptime.seconds ?? host?.uptimeSeconds) : host?.uptimeSeconds))
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
            }
            HStack(alignment: .center, spacing: 18) {
                RingGauge(percent: host?.cpuPercent, label: "CPU", size: 86, line: 9, tint: LuxTheme.violet)
                RingGauge(percent: host?.memPercent, label: "Mem", size: 86, line: 9, tint: LuxTheme.accent)
                RingGauge(percent: diskPercent, label: "Disk", size: 86, line: 9, tint: LuxTheme.warn)
                VStack(alignment: .leading, spacing: 10) {
                    MetricColumn(
                        title: "Download",
                        value: LuxFormat.bps(host?.network?.rxBps ?? (name == "valhal" ? payload.wan.rxBps : nil)),
                        color: LuxTheme.download,
                        valueSize: 22
                    )
                    MetricColumn(
                        title: "Upload",
                        value: LuxFormat.bps(host?.network?.txBps ?? (name == "valhal" ? payload.wan.txBps : nil)),
                        color: LuxTheme.upload,
                        valueSize: 22
                    )
                }
                MiniSparkline(values: sparkValues, tint: LuxTheme.accent)
                    .frame(maxWidth: .infinity, minHeight: 72, maxHeight: 86)
            }
            Spacer(minLength: 0)
        }
    }

    private var diskPercent: Double? {
        if name == "valhal" { return payload.storage.usedPercent }
        return payload.storage.disks.first(where: { $0.host == name })?.usedPercent
    }

    private var sparkValues: [Double] {
        let history = host?.cpuHistory.map(\.value) ?? []
        if history.count >= 2 { return history }
        if let cpu = host?.cpuPercent { return [cpu, cpu] }
        return [0, 0]
    }
}
