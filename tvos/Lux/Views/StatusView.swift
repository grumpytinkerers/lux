import SwiftUI

struct StatusOverviewView: View {
    @EnvironmentObject private var store: WallboardStore
    @Binding var selectedHost: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Host Overview")
                    .font(.system(size: 30, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                sourceHealth
                Text(store.payload.alerts.message)
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(LuxTheme.alertColor(store.payload.alerts.level))
            }
            GeometryReader { geo in
                let gap: CGFloat = 14
                let stripHeight: CGFloat = 148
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

    private var sourceHealth: some View {
        let total = store.payload.sources.count
        let ok = store.payload.sources.values.filter { $0.status == "ok" }.count
        return Text(total == 0 ? "sources n/a" : "\(ok)/\(total) sources ok")
            .font(.system(size: 15, weight: .semibold))
            .foregroundStyle(ok == total && total > 0 ? LuxTheme.mint : LuxTheme.warn)
            .padding(.trailing, 12)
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
        HStack(alignment: .top, spacing: 16) {
            raidTile
            smartTile
            xyopsTile
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(LuxTheme.card)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(LuxTheme.border, lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private var raidTile: some View {
        let used = store.payload.storage.usedPercent ?? 0
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Image(systemName: "externaldrive")
                    .foregroundStyle(store.payload.storage.failedDisks == 0 ? LuxTheme.mint : LuxTheme.bad)
                Text("\(store.payload.storage.raidLevel.uppercased()) \(store.payload.storage.device)")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text(store.payload.storage.raidState)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
            }
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(LuxTheme.cardAlt)
                    HStack(spacing: 0) {
                        Capsule()
                            .fill(LuxTheme.gaugeColor(used))
                            .frame(width: max(8, geo.size.width * min(max(used / 100, 0), 1)))
                        Spacer(minLength: 0)
                    }
                }
            }
            .frame(height: 14)
            HStack {
                Text("\(LuxFormat.tb(store.payload.storage.usedTb)) / \(LuxFormat.tb(store.payload.storage.totalTb))")
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text("\(Int(store.payload.storage.activeDisks ?? 0)) active / \(store.payload.storage.failedDisks) failed")
                    .foregroundStyle(store.payload.storage.failedDisks == 0 ? LuxTheme.mint : LuxTheme.bad)
            }
            .font(.system(size: 13, weight: .semibold))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var smartTile: some View {
        let disks = store.payload.storage.smart.isEmpty
            ? store.payload.storage.temps.map { SmartDisk(host: $0.host, device: $0.device, tempC: $0.celsius, errors: 0, health: "ok") }
            : store.payload.storage.smart
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Image(systemName: "checkmark.shield")
                    .foregroundStyle(store.payload.storage.smartErrorCount == 0 ? LuxTheme.mint : LuxTheme.bad)
                Text("SMART")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text(store.payload.storage.smartErrorCount == 0 ? "ok" : "\(store.payload.storage.smartErrorCount) errors")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(store.payload.storage.smartErrorCount == 0 ? LuxTheme.mint : LuxTheme.bad)
            }
            HStack(spacing: 6) {
                ForEach(disks.prefix(6)) { disk in
                    VStack(spacing: 2) {
                        Text(disk.device)
                            .font(.system(size: 11, weight: .bold, design: .monospaced))
                            .foregroundStyle(LuxTheme.muted)
                        Text(LuxFormat.temp(disk.tempC))
                            .font(.system(size: 13, weight: .bold))
                            .foregroundStyle(LuxTheme.text)
                    }
                    .padding(.horizontal, 8)
                    .padding(.vertical, 6)
                    .background(smartTint(disk).opacity(0.22))
                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(smartTint(disk), lineWidth: 1))
                    .clipShape(RoundedRectangle(cornerRadius: 8))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var xyopsTile: some View {
        let active = store.payload.xyops.alerts.filter(\.active)
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Image(systemName: "bell.badge")
                    .foregroundStyle(active.isEmpty ? LuxTheme.mint : LuxTheme.warn)
                Text("xyOps")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text(active.isEmpty ? "clear" : "\(active.count) alerts")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(active.isEmpty ? LuxTheme.mint : LuxTheme.warn)
            }
            if active.isEmpty {
                Text("No active alerts")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
            } else {
                ForEach(active.prefix(3)) { alert in
                    HStack(spacing: 8) {
                        StatusPill(text: alert.severity, tint: severityTint(alert.severity))
                        Text(alert.host.isEmpty ? "host" : alert.host)
                            .foregroundStyle(LuxTheme.muted)
                        Text(alert.message.isEmpty ? alert.title : alert.message)
                            .foregroundStyle(LuxTheme.text)
                            .lineLimit(1)
                    }
                    .font(.system(size: 12, weight: .semibold))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func smartTint(_ disk: SmartDisk) -> Color {
        if disk.errors > 0 { return LuxTheme.bad }
        let health = disk.health.lowercased()
        if !health.isEmpty && !["ok", "passed", "true", "healthy", "unknown"].contains(health) { return LuxTheme.bad }
        let temp = disk.tempC ?? 0
        if temp >= 50 { return LuxTheme.bad }
        if temp >= 42 { return LuxTheme.warn }
        return LuxTheme.mint
    }

    private func severityTint(_ severity: String) -> Color {
        switch severity.lowercased() {
        case "critical", "crit", "error": return LuxTheme.bad
        case "warning", "warn": return LuxTheme.warn
        default: return LuxTheme.accent
        }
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
                StatusPill(text: host?.online == true ? "Active" : "Down", tint: host?.online == true ? LuxTheme.mint : LuxTheme.bad)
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
        return host?.diskPercent ?? payload.storage.disks.first(where: { $0.host == name })?.usedPercent
    }

    private var sparkValues: [Double] {
        let history = host?.cpuHistory.map(\.value) ?? []
        if history.count >= 2 { return history }
        if let cpu = host?.cpuPercent { return [cpu, cpu] }
        return [0, 0]
    }
}
