import SwiftUI

struct MachineDetailView: View {
    let hostName: String
    let onBack: () -> Void
    @EnvironmentObject private var store: WallboardStore
    @FocusState private var identityFocused: Bool

    var host: HostInfo? {
        store.payload.hosts.first(where: { $0.host == hostName })
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(hostName)
                    .font(.system(size: 30, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text("Press Menu to return")
                    .foregroundStyle(LuxTheme.muted)
                Button("Overview", action: onBack)
                    .buttonStyle(PillButtonStyle())
            }
            GeometryReader { geo in
                let gap: CGFloat = 12
                let topH = geo.size.height * 0.30
                let midH = geo.size.height * 0.32
                let botH = geo.size.height - topH - midH - gap * 2
                VStack(spacing: gap) {
                    HStack(alignment: .top, spacing: gap) {
                        identityCard
                            .frame(width: geo.size.width * 0.32, height: topH)
                        VStack(spacing: gap) {
                            specsStrip
                            resourcesStrip
                        }
                        .frame(width: geo.size.width * 0.68 - gap, height: topH)
                    }
                    HStack(spacing: gap) {
                        SectionCard(title: "CPU trend") {
                            AreaTrendChart(
                                title: "CPU",
                                metric: LuxFormat.percent(host?.cpuPercent),
                                alert: (host?.cpuPercent ?? 0) > 80 ? "High" : nil,
                                warning: (host?.cpuPercent ?? 0) > 80,
                                points: cpuPoints,
                                tint: LuxTheme.violet
                            )
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: midH)
                        SectionCard(title: "Memory trend") {
                            AreaTrendChart(
                                title: "Memory",
                                metric: memoryMetric,
                                alert: (host?.memPercent ?? 0) > 80 ? "High" : nil,
                                warning: (host?.memPercent ?? 0) > 80,
                                points: memPoints,
                                tint: LuxTheme.accent
                            )
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: midH)
                    }
                    HStack(spacing: gap) {
                        SectionCard(title: "Top consumers") {
                            HorizontalBreakdownChart(title: "Containers by memory", rows: consumerRows, unitSuffix: "%")
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: botH)
                        SectionCard(title: "Bandwidth") {
                            VerticalUsageChart(
                                title: "WAN history",
                                rangeLabel: "recent",
                                points: bandwidthPoints,
                                tint: LuxTheme.mint
                            )
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: botH)
                    }
                }
            }
        }
        .onExitCommand(perform: onBack)
    }

    private var identityCard: some View {
        SectionCard(title: "Identity") {
            VStack(alignment: .leading, spacing: 12) {
                Button(action: {}) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(hostName)
                            .font(.system(size: 28, weight: .heavy, design: .rounded))
                            .foregroundStyle(LuxTheme.text)
                        Text(primaryAddress)
                            .font(.system(size: 26, weight: .bold, design: .monospaced))
                            .foregroundStyle(LuxTheme.accent)
                            .blur(radius: identityFocused ? 0 : 6)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .buttonStyle(.plain)
                .focused($identityFocused)
                StatusPill(text: host?.online == false ? "Down" : "Active", tint: host?.online == false ? LuxTheme.bad : LuxTheme.mint)
                metaRow("Uptime", LuxFormat.uptime(host?.uptimeSeconds))
                metaRow("Load", "\(LuxFormat.load(host?.load1))  \(LuxFormat.load(host?.load5))  \(LuxFormat.load(host?.load15))")
                metaRow("Temp", LuxFormat.temp(host?.tempC))
                metaRow("Interface", host?.network?.interfaceName ?? "n/a")
            }
        }
    }

    private var specsStrip: some View {
        HStack(spacing: 10) {
            SpecBadge(symbol: "cpu", label: "CPU", value: host?.coreCount.map { "\(Int($0)) cores" } ?? "n/a")
            SpecBadge(symbol: "memorychip", label: "Memory", value: LuxFormat.bytes(host?.mem?.totalBytes ?? host?.mem?.total))
            SpecBadge(symbol: "internaldrive", label: "SSD", value: LuxFormat.percent(diskPercent))
            SpecBadge(symbol: "externaldrive", label: hostName == "valhal" ? "RAID" : "HDD", value: hostName == "valhal" ? LuxFormat.percent(store.payload.storage.usedPercent) : LuxFormat.bytes(host?.diskIo?.readTotalBytes))
            SpecBadge(symbol: "clock", label: "Uptime", value: LuxFormat.uptime(host?.uptimeSeconds))
        }
        .padding(14)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(LuxTheme.card)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(LuxTheme.border, lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private var resourcesStrip: some View {
        HStack(spacing: 8) {
            InlineRingGauge(percent: host?.cpuPercent, title: "CPU", subtitle: LuxFormat.percent(host?.cpuPercent), tint: LuxTheme.violet, size: 64)
            InlineRingGauge(percent: host?.memPercent, title: "Memory", subtitle: memoryMetric, tint: LuxTheme.accent, size: 64)
            InlineRingGauge(percent: diskPercent, title: "SSD", subtitle: LuxFormat.percent(diskPercent), tint: LuxTheme.warn, size: 64)
            InlineRingGauge(percent: raidOrNetPercent, title: hostName == "valhal" ? "RAID" : "Net", subtitle: LuxFormat.percent(raidOrNetPercent), tint: LuxTheme.magenta, size: 64)
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(LuxTheme.card)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(LuxTheme.border, lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private var primaryAddress: String {
        if hostName == "valhal" {
            let wan = store.payload.wan.ip
            if !wan.isEmpty { return wan }
        }
        if let ip = store.payload.xyops.servers.first(where: { $0.hostname == hostName || $0.id == hostName })?.ip, !ip.isEmpty {
            return ip
        }
        return hostName
    }

    private var diskPercent: Double? {
        if hostName == "valhal" {
            return store.payload.storage.disks.first(where: { $0.host == "valhal" && $0.path != "/mnt/md0" })?.usedPercent
                ?? store.payload.storage.disks.first(where: { $0.host == hostName })?.usedPercent
        }
        return store.payload.storage.disks.first(where: { $0.host == hostName })?.usedPercent
    }

    private var raidOrNetPercent: Double? {
        if hostName == "valhal" { return store.payload.storage.usedPercent }
        let down = host?.network?.rxBps ?? 0
        let up = host?.network?.txBps ?? 0
        let total = down + up
        guard total > 0 else { return 0 }
        return min(100, (down / max(total, 1)) * 100)
    }

    private var memoryMetric: String {
        "\(LuxFormat.bytes(host?.mem?.usedBytes ?? host?.mem?.used)) / \(LuxFormat.bytes(host?.mem?.totalBytes ?? host?.mem?.total))"
    }

    private var cpuPoints: [ChartPoint] {
        let points = ChartSeries.history(host?.cpuHistory ?? [], prefix: "cpu")
        return points.isEmpty ? ChartSeries.fallback(value: host?.cpuPercent, prefix: "cpu") : points
    }

    private var memPoints: [ChartPoint] {
        let points = ChartSeries.history(host?.memHistory ?? [], prefix: "mem")
        return points.isEmpty ? ChartSeries.fallback(value: host?.memPercent, prefix: "mem") : points
    }

    private var consumerRows: [NamedBar] {
        let palette = [LuxTheme.violet, LuxTheme.accent, LuxTheme.warn, LuxTheme.magenta, LuxTheme.mint]
        let items: [ContainerItem]
        if hostName == "odin" {
            items = Array(store.payload.containers.items.sorted { ($0.memUsedBytes ?? 0) > ($1.memUsedBytes ?? 0) }.prefix(5))
        } else {
            items = []
        }
        if items.isEmpty {
            let cores = host?.cpu?.cores.prefix(5) ?? []
            return cores.enumerated().map { index, core in
                NamedBar(name: core.id, value: core.totalPct ?? 0, tint: palette[index % palette.count])
            }
        }
        return items.enumerated().map { index, item in
            NamedBar(name: item.name, value: item.memPct ?? item.memPercent ?? 0, tint: palette[index % palette.count])
        }
    }

    private var bandwidthPoints: [ChartPoint] {
        let history = store.payload.wan.rxHistory
        if history.isEmpty {
            return ChartSeries.fallback(value: host?.network?.rxBps, prefix: "bw")
        }
        return ChartSeries.history(Array(history.suffix(16)), prefix: "bw")
    }

    private func metaRow(_ title: String, _ value: String) -> some View {
        HStack {
            Text(title)
                .foregroundStyle(LuxTheme.muted)
            Spacer()
            Text(value)
                .foregroundStyle(LuxTheme.text)
        }
        .font(.system(size: 15, weight: .semibold))
    }
}
