import SwiftUI

struct NetworkSectionView: View {
    @EnvironmentObject private var store: WallboardStore

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Text("Network")
                    .font(.system(size: 32, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                IpPill(title: "WAN", value: store.payload.wan.ip)
                HStack(spacing: 8) {
                    IpPill(title: "VPN", value: store.payload.vpn.ip)
                    StatusPill(
                        text: store.payload.vpn.healthy ? store.payload.vpn.state : (store.payload.vpn.state.isEmpty ? "down" : store.payload.vpn.state),
                        tint: store.payload.vpn.healthy ? LuxTheme.mint : LuxTheme.bad
                    )
                }
            }
            GeometryReader { geo in
                let gap: CGFloat = 12
                let topH = geo.size.height * 0.28
                let midH = geo.size.height * 0.34
                let botH = geo.size.height - topH - midH - gap * 2
                VStack(spacing: gap) {
                    HStack(spacing: gap) {
                        liveCard.frame(width: geo.size.width * 0.62, height: topH)
                        devicesCard.frame(width: geo.size.width * 0.38 - gap, height: topH)
                    }
                    HStack(spacing: gap) {
                        SectionCard(title: "Speedtest") {
                            AreaTrendChart(
                                title: "",
                                metric: "\(LuxFormat.mbps(store.payload.speedtest.downloadMbps))  \(LuxFormat.mbps(store.payload.speedtest.uploadMbps))",
                                points: speedPoints,
                                secondary: uploadPoints,
                                tint: LuxTheme.download,
                                secondaryTint: LuxTheme.upload,
                                primaryName: "Download",
                                secondaryName: "Upload",
                                zeroBased: true
                            )
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: midH)
                        SectionCard(title: "Latency") {
                            AreaTrendChart(
                                title: "",
                                metric: "\(LuxFormat.ping(store.payload.speedtest.pingMs))  \(LuxFormat.ping(store.payload.speedtest.jitterMs))",
                                alert: (store.payload.speedtest.pingMs ?? 0) > 40 ? "High" : nil,
                                warning: (store.payload.speedtest.pingMs ?? 0) > 40,
                                points: pingPoints,
                                secondary: jitterPoints,
                                tint: LuxTheme.magenta,
                                secondaryTint: LuxTheme.violet,
                                primaryName: "Ping",
                                secondaryName: "Jitter",
                                zeroBased: true
                            )
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: midH)
                    }
                    HStack(spacing: gap) {
                        SectionCard(title: "AdGuard") {
                            HStack(alignment: .top, spacing: 16) {
                                DonutGauge(percent: store.payload.adguard.blockPercent, tint: LuxTheme.magenta, size: 108)
                                VStack(alignment: .leading, spacing: 8) {
                                    MetricColumn(title: "Queries", value: LuxFormat.grouped(store.payload.adguard.queries), color: LuxTheme.text, valueSize: 18)
                                    MetricColumn(title: "Blocked", value: LuxFormat.grouped(store.payload.adguard.blocked), color: LuxTheme.magenta, valueSize: 18)
                                    MetricColumn(title: "Allowed", value: LuxFormat.grouped(store.payload.adguard.allowed), color: LuxTheme.mint, valueSize: 18)
                                    MetricColumn(title: "Avg", value: LuxFormat.ping(store.payload.adguard.avgProcessingMs), color: LuxTheme.muted, valueSize: 16)
                                }
                                HorizontalBreakdownChart(title: "", rows: domainRows, emptyLabel: "No blocked domains")
                            }
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: botH)
                        SectionCard(title: dnsVolumeTitle) {
                            VerticalUsageChart(
                                title: "",
                                rangeLabel: store.payload.adguard.timeUnits == "days" ? "30d" : "24h",
                                points: hourlyPoints,
                                secondary: blockedPoints,
                                tint: LuxTheme.mint,
                                secondaryTint: LuxTheme.magenta,
                                primaryName: "Queries",
                                secondaryName: "Blocked"
                            )
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: botH)
                    }
                }
            }
        }
    }

    private var liveCard: some View {
        SectionCard(title: "Live WAN") {
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 18) {
                    MetricColumn(title: "Download", value: LuxFormat.bps(store.payload.wan.rxBps), color: LuxTheme.download, valueSize: 20)
                    MetricColumn(title: "Upload", value: LuxFormat.bps(store.payload.wan.txBps), color: LuxTheme.upload, valueSize: 20)
                    MetricColumn(title: "Speed down", value: LuxFormat.mbps(store.payload.speedtest.downloadMbps), color: LuxTheme.download, valueSize: 20)
                    MetricColumn(title: "Speed up", value: LuxFormat.mbps(store.payload.speedtest.uploadMbps), color: LuxTheme.upload, valueSize: 20)
                    MetricColumn(title: "Ping", value: LuxFormat.ping(store.payload.speedtest.pingMs), color: LuxTheme.text, valueSize: 20)
                    MetricColumn(title: "Loss", value: LuxFormat.percentFine(store.payload.speedtest.lossPct), color: LuxTheme.warn, valueSize: 20)
                }
                AreaTrendChart(
                    title: "",
                    metric: "Mbps",
                    points: wanRxPoints,
                    secondary: wanTxPoints,
                    tint: LuxTheme.download,
                    secondaryTint: LuxTheme.upload,
                    primaryName: "Download",
                    secondaryName: "Upload",
                    zeroBased: true
                )
            }
        }
    }

    private var dnsVolumeTitle: String {
        store.payload.adguard.timeUnits == "days" ? "DNS Volume (30d)" : "DNS Volume (24h)"
    }

    private var devicesCard: some View {
        let lan = store.payload.lanClients
        let fallback = lan.isEmpty
        let clients = Array(lan.prefix(7))
        let topClients = Array(store.payload.adguard.topClients.prefix(7))
        let peak = max(clients.map { ($0.rxBps ?? 0) + ($0.txBps ?? 0) }.max() ?? 1, 1)
        let clientPeak = max(topClients.map(\.count).max() ?? 1, 1)
        return SectionCard(title: fallback ? "DNS Clients  \(topClients.count)" : "Connected Devices  \(lan.count)") {
            VStack(alignment: .leading, spacing: 7) {
                if fallback {
                    Text("Top clients")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(LuxTheme.muted)
                    if topClients.isEmpty {
                        Text("No LAN clients")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(LuxTheme.muted)
                    } else {
                        ForEach(topClients) { client in
                            VStack(alignment: .leading, spacing: 3) {
                                HStack {
                                    Text(client.name)
                                        .font(.system(size: 14, weight: .semibold))
                                        .foregroundStyle(LuxTheme.text)
                                        .lineLimit(1)
                                    Spacer()
                                    Text("\(client.count)")
                                        .font(.system(size: 12, weight: .semibold, design: .monospaced))
                                        .foregroundStyle(LuxTheme.accent)
                                }
                                UsageBar(percent: (Double(client.count) / Double(clientPeak)) * 100, tint: LuxTheme.accent)
                            }
                        }
                    }
                } else {
                    ForEach(clients) { client in
                        VStack(alignment: .leading, spacing: 3) {
                            HStack {
                                Text(client.hostname)
                                    .font(.system(size: 14, weight: .semibold))
                                    .foregroundStyle(LuxTheme.text)
                                    .lineLimit(1)
                                Spacer()
                                Text(client.band.isEmpty ? client.group : client.band)
                                    .font(.system(size: 11, weight: .semibold))
                                    .foregroundStyle(LuxTheme.muted)
                                Text(LuxFormat.bps(client.rxBps))
                                    .foregroundStyle(LuxTheme.download)
                                Text(LuxFormat.bps(client.txBps))
                                    .foregroundStyle(LuxTheme.upload)
                            }
                            .font(.system(size: 12, weight: .semibold, design: .monospaced))
                            UsageBar(percent: (((client.rxBps ?? 0) + (client.txBps ?? 0)) / peak) * 100, tint: LuxTheme.accent)
                        }
                    }
                }
            }
        }
    }

    private var speedPoints: [ChartPoint] {
        ChartSeries.speedSamples(store.payload.speedtest.history, series: "download") { $0.downloadMbps }
    }

    private var uploadPoints: [ChartPoint] {
        ChartSeries.speedSamples(store.payload.speedtest.history, series: "upload") { $0.uploadMbps }
    }

    private var pingPoints: [ChartPoint] {
        ChartSeries.speedSamples(store.payload.speedtest.history, series: "ping") { $0.pingMs }
    }

    private var jitterPoints: [ChartPoint] {
        let points = ChartSeries.speedSamples(store.payload.speedtest.history, series: "jitter") { $0.jitterMs }
        return points.contains(where: { $0.value > 0 }) ? points : []
    }

    private var wanRxPoints: [ChartPoint] {
        ChartSeries.history(Array(store.payload.wan.rxHistory.suffix(24)), prefix: "wan-rx")
    }

    private var wanTxPoints: [ChartPoint] {
        ChartSeries.history(Array(store.payload.wan.txHistory.suffix(24)), prefix: "wan-tx")
    }

    private var domainRows: [NamedBar] {
        let palette = [LuxTheme.violet, LuxTheme.accent, LuxTheme.warn, LuxTheme.magenta, LuxTheme.mint]
        return store.payload.adguard.topBlockedDomains.prefix(5).enumerated().map { index, item in
            NamedBar(name: item.name, value: Double(item.count), tint: palette[index % palette.count])
        }
    }

    private var hourlyPoints: [ChartPoint] {
        store.payload.adguard.hourlyQueries.enumerated().map { index, value in
            ChartPoint(id: "hr-\(index)", label: "\(index)", value: value, series: "queries", index: index)
        }
    }

    private var blockedPoints: [ChartPoint] {
        store.payload.adguard.hourlyBlocked.enumerated().map { index, value in
            ChartPoint(id: "hb-\(index)", label: "\(index)", value: value, series: "blocked", index: index)
        }
    }
}
