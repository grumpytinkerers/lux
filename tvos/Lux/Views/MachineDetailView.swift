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
                let midH = geo.size.height * 0.34
                let botH = geo.size.height - topH - midH - gap * 2
                VStack(spacing: gap) {
                    HStack(alignment: .top, spacing: gap) {
                        identityCard
                            .frame(width: geo.size.width * 0.34, height: topH)
                        VStack(spacing: gap) {
                            specsStrip
                            resourcesStrip
                        }
                        .frame(width: geo.size.width * 0.66 - gap, height: topH)
                    }
                    HStack(spacing: gap) {
                        SectionCard(title: "CPU") {
                            VStack(alignment: .leading, spacing: 8) {
                                cpuSplitRow
                                AreaTrendChart(
                                    title: "",
                                    metric: LuxFormat.percent(host?.cpuPercent),
                                    alert: (host?.cpuPercent ?? 0) > 80 ? "High" : nil,
                                    warning: (host?.cpuPercent ?? 0) > 80,
                                    points: cpuPoints,
                                    tint: LuxTheme.violet,
                                    primaryName: "CPU",
                                    zeroBased: true
                                )
                            }
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: midH)
                        SectionCard(title: "Memory") {
                            VStack(alignment: .leading, spacing: 8) {
                                memoryBreakdown
                                AreaTrendChart(
                                    title: "",
                                    metric: memoryMetric,
                                    alert: (host?.memPercent ?? 0) > 80 ? "High" : nil,
                                    warning: (host?.memPercent ?? 0) > 80,
                                    points: memPoints,
                                    tint: LuxTheme.accent,
                                    primaryName: "Memory",
                                    zeroBased: true
                                )
                            }
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: midH)
                    }
                    HStack(spacing: gap) {
                        SectionCard(title: consumerTitle) {
                            if showingCores {
                                CoreDotMatrix(cores: host?.cpu?.cores ?? [])
                            } else {
                                HorizontalBreakdownChart(title: "", rows: consumerRows, unitSuffix: "%")
                            }
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: botH)
                        SectionCard(title: bandwidthTitle) {
                            AreaTrendChart(
                                title: "",
                                metric: "\(LuxFormat.bps(rxRate))  \(LuxFormat.bps(txRate))",
                                points: rxPoints,
                                secondary: txPoints,
                                tint: LuxTheme.download,
                                secondaryTint: LuxTheme.upload,
                                primaryName: "RX",
                                secondaryName: "TX",
                                zeroBased: true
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
            HStack(alignment: .center, spacing: 14) {
                VStack(alignment: .leading, spacing: 10) {
                    Button(action: {}) {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(hostName)
                                .font(.system(size: 26, weight: .heavy, design: .rounded))
                                .foregroundStyle(LuxTheme.text)
                            Text(primaryAddress)
                                .font(.system(size: 22, weight: .bold, design: .monospaced))
                                .foregroundStyle(LuxTheme.accent)
                                .blur(radius: identityFocused ? 0 : 6)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .buttonStyle(.plain)
                    .focused($identityFocused)
                    StatusPill(text: host?.online == true ? "Active" : "Down", tint: host?.online == true ? LuxTheme.mint : LuxTheme.bad)
                    metaRow("Uptime", LuxFormat.uptime(host?.uptimeSeconds))
                    metaRow("Temp", LuxFormat.temp(host?.tempC))
                    metaRow("Interface", host?.network?.interfaceName ?? "n/a")
                    metaRow("Disk I/O", "\(LuxFormat.rate(host?.diskIo?.readBps)) / \(LuxFormat.rate(host?.diskIo?.writeBps))")
                }
                LoadRings(
                    load1: host?.load1,
                    load5: host?.load5,
                    load15: host?.load15,
                    cores: host?.coreCount
                )
            }
        }
    }

    private var specsStrip: some View {
        HStack(spacing: 10) {
            SpecBadge(symbol: "cpu", label: "CPU", value: host?.coreCount.map { "\(Int($0)) cores" } ?? "n/a")
            SpecBadge(symbol: "memorychip", label: "Memory", value: LuxFormat.bytes(host?.mem?.totalBytes ?? host?.mem?.total))
            SpecBadge(symbol: "internaldrive", label: "Disk", value: diskSpecValue)
            SpecBadge(symbol: "externaldrive", label: hostName == "valhal" ? "RAID" : "I/O", value: storageOrIoValue)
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
            InlineRingGauge(percent: host?.cpuPercent, title: "CPU", subtitle: LuxFormat.percent(host?.cpuPercent), tint: LuxTheme.violet, size: 58)
            InlineRingGauge(percent: host?.memPercent, title: "Memory", subtitle: memoryMetric, tint: LuxTheme.accent, size: 58)
            InlineRingGauge(percent: diskPercent, title: "Disk", subtitle: LuxFormat.percent(diskPercent), tint: LuxTheme.warn, size: 58)
            InlineRingGauge(percent: fourthRingPercent, title: fourthRingTitle, subtitle: fourthRingSubtitle, tint: LuxTheme.magenta, size: 58)
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(LuxTheme.card)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(LuxTheme.border, lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private var cpuSplitRow: some View {
        HStack(spacing: 16) {
            MetricColumn(title: "User", value: LuxFormat.percent(host?.cpu?.userPct, decimals: 1), color: LuxTheme.user, valueSize: 16)
            MetricColumn(title: "Sys", value: LuxFormat.percent(host?.cpu?.sysPct, decimals: 1), color: LuxTheme.sys, valueSize: 16)
            MetricColumn(title: "I/O wait", value: LuxFormat.percent(host?.cpu?.iowaitPct, decimals: 1), color: LuxTheme.iowait, valueSize: 16)
            Spacer(minLength: 0)
        }
    }

    private var memoryBreakdown: some View {
        VStack(alignment: .leading, spacing: 6) {
            UsageBar(percent: host?.memPercent, tint: LuxTheme.accent)
            HStack(spacing: 16) {
                MetricColumn(title: "Used", value: LuxFormat.bytes(host?.mem?.usedBytes ?? host?.mem?.used), color: LuxTheme.accent, valueSize: 15)
                MetricColumn(title: "Cache", value: LuxFormat.bytes(host?.mem?.cachedBytes), color: LuxTheme.violet, valueSize: 15)
                MetricColumn(title: "Available", value: LuxFormat.bytes(host?.mem?.available ?? host?.mem?.freeBytes), color: LuxTheme.mint, valueSize: 15)
            }
        }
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
        if let value = host?.diskPercent { return value }
        if hostName == "valhal" {
            return store.payload.storage.disks.first(where: { $0.host == "valhal" && $0.path != "/mnt/md0" })?.usedPercent
                ?? store.payload.storage.disks.first(where: { $0.host == hostName })?.usedPercent
        }
        return store.payload.storage.disks.first(where: { $0.host == hostName })?.usedPercent
    }

    private var diskSpecValue: String {
        if let total = host?.diskTotalBytes {
            return "\(LuxFormat.percent(diskPercent))  \(LuxFormat.bytes(total))"
        }
        return LuxFormat.percent(diskPercent)
    }

    private var storageOrIoValue: String {
        if hostName == "valhal" {
            return "\(LuxFormat.percent(store.payload.storage.usedPercent))  \(LuxFormat.tb(store.payload.storage.usedTb))"
        }
        return "\(LuxFormat.rate(host?.diskIo?.readBps)) / \(LuxFormat.rate(host?.diskIo?.writeBps))"
    }

    private var fourthRingTitle: String {
        hostName == "valhal" ? "RAID" : "Swap"
    }

    private var fourthRingPercent: Double? {
        if hostName == "valhal" { return store.payload.storage.usedPercent }
        return host?.mem?.swapPercent
    }

    private var fourthRingSubtitle: String {
        if hostName == "valhal" { return LuxFormat.percent(store.payload.storage.usedPercent) }
        if let swap = host?.mem?.swapPercent { return LuxFormat.percent(swap) }
        return "\(LuxFormat.bps(host?.network?.rxBps)) RX"
    }

    private var memoryMetric: String {
        "\(LuxFormat.bytes(host?.mem?.usedBytes ?? host?.mem?.used)) / \(LuxFormat.bytes(host?.mem?.totalBytes ?? host?.mem?.total))"
    }

    private var cpuPoints: [ChartPoint] {
        ChartSeries.history(host?.cpuHistory ?? [], prefix: "cpu")
    }

    private var memPoints: [ChartPoint] {
        ChartSeries.history(host?.memHistory ?? [], prefix: "mem")
    }

    private var showingCores: Bool {
        hostName != "odin" || store.payload.containers.items.isEmpty
    }

    private var consumerTitle: String {
        showingCores ? "Top CPU Cores" : "Top consumers"
    }

    private var consumerRows: [NamedBar] {
        let palette = [LuxTheme.violet, LuxTheme.accent, LuxTheme.warn, LuxTheme.magenta, LuxTheme.mint]
        if hostName == "odin" {
            let items = Array(store.payload.containers.items.sorted { ($0.memUsedBytes ?? 0) > ($1.memUsedBytes ?? 0) }.prefix(5))
            if !items.isEmpty {
                return items.enumerated().map { index, item in
                    NamedBar(name: item.name, value: item.memPct ?? item.memPercent ?? 0, tint: palette[index % palette.count])
                }
            }
        }
        let cores = host?.cpu?.cores.sorted { ($0.totalPct ?? 0) > ($1.totalPct ?? 0) }.prefix(5) ?? []
        return cores.enumerated().map { index, core in
            NamedBar(name: core.id, value: core.totalPct ?? 0, tint: palette[index % palette.count])
        }
    }

    private var bandwidthTitle: String {
        hostName == "valhal" ? "WAN RX / TX" : "Host RX / TX"
    }

    private var rxRate: Double? {
        hostName == "valhal" ? (store.payload.wan.rxBps ?? host?.network?.rxBps) : host?.network?.rxBps
    }

    private var txRate: Double? {
        hostName == "valhal" ? (store.payload.wan.txBps ?? host?.network?.txBps) : host?.network?.txBps
    }

    private var rxPoints: [ChartPoint] {
        if hostName == "valhal" {
            return ChartSeries.history(Array(store.payload.wan.rxHistory.suffix(16)), prefix: "rx")
        }
        let history = host?.rxHistory.isEmpty == false ? host?.rxHistory ?? [] : host?.network?.rxHistory ?? []
        return ChartSeries.history(Array(history.suffix(16)), prefix: "rx")
    }

    private var txPoints: [ChartPoint] {
        if hostName == "valhal" {
            return ChartSeries.history(Array(store.payload.wan.txHistory.suffix(16)), prefix: "tx")
        }
        let history = host?.txHistory.isEmpty == false ? host?.txHistory ?? [] : host?.network?.txHistory ?? []
        return ChartSeries.history(Array(history.suffix(16)), prefix: "tx")
    }

    private func metaRow(_ title: String, _ value: String) -> some View {
        HStack {
            Text(title)
                .foregroundStyle(LuxTheme.muted)
            Spacer()
            Text(value)
                .foregroundStyle(LuxTheme.text)
        }
        .font(.system(size: 14, weight: .semibold))
    }
}
