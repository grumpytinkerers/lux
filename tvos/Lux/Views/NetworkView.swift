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
                IpPill(title: "VPN", value: store.payload.vpn.ip)
            }
            GeometryReader { geo in
                let gap: CGFloat = 12
                let topH = geo.size.height * 0.22
                let midH = geo.size.height * 0.38
                let botH = geo.size.height - topH - midH - gap * 2
                VStack(spacing: gap) {
                    HStack(spacing: gap) {
                        liveCard.frame(width: geo.size.width * 0.62, height: topH)
                        devicesCard.frame(width: geo.size.width * 0.38 - gap, height: topH)
                    }
                    HStack(spacing: gap) {
                        SectionCard(title: "Speedtest") {
                            AreaTrendChart(
                                title: "Download / Upload",
                                metric: "\(LuxFormat.mbps(store.payload.speedtest.downloadMbps))  \(LuxFormat.mbps(store.payload.speedtest.uploadMbps))",
                                points: speedPoints,
                                secondary: uploadPoints,
                                tint: LuxTheme.accent,
                                secondaryTint: LuxTheme.mint
                            )
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: midH)
                        SectionCard(title: "Latency") {
                            AreaTrendChart(
                                title: "Ping / Jitter",
                                metric: "\(LuxFormat.ping(store.payload.speedtest.pingMs))  \(LuxFormat.ping(store.payload.speedtest.jitterMs))",
                                alert: (store.payload.speedtest.pingMs ?? 0) > 40 ? "High" : nil,
                                warning: (store.payload.speedtest.pingMs ?? 0) > 40,
                                points: pingPoints,
                                secondary: jitterPoints,
                                tint: LuxTheme.magenta,
                                secondaryTint: LuxTheme.warn
                            )
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: midH)
                    }
                    HStack(spacing: gap) {
                        SectionCard(title: "AdGuard domains") {
                            HorizontalBreakdownChart(title: "Top blocked", rows: domainRows)
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: botH)
                        SectionCard(title: "DNS volume") {
                            VerticalUsageChart(
                                title: "Hourly queries",
                                rangeLabel: "24h",
                                points: hourlyPoints,
                                tint: LuxTheme.mint
                            )
                        }
                        .frame(width: (geo.size.width - gap) / 2, height: botH)
                    }
                }
            }
        }
    }

    private var liveCard: some View {
        SectionCard(title: "Live WAN and Sleipnir") {
            HStack(spacing: 22) {
                MetricColumn(title: "Download", value: LuxFormat.bps(store.payload.wan.rxBps), color: LuxTheme.download, valueSize: 22)
                MetricColumn(title: "Upload", value: LuxFormat.bps(store.payload.wan.txBps), color: LuxTheme.upload, valueSize: 22)
                MetricColumn(title: "Speed down", value: LuxFormat.mbps(store.payload.speedtest.downloadMbps), color: LuxTheme.download, valueSize: 22)
                MetricColumn(title: "Speed up", value: LuxFormat.mbps(store.payload.speedtest.uploadMbps), color: LuxTheme.upload, valueSize: 22)
                MetricColumn(title: "Ping", value: LuxFormat.ping(store.payload.speedtest.pingMs), color: LuxTheme.text, valueSize: 22)
                MetricColumn(title: "Loss", value: LuxFormat.percentFine(store.payload.speedtest.lossPct), color: LuxTheme.warn, valueSize: 22)
            }
        }
    }

    private var devicesCard: some View {
        SectionCard(title: "Connected Devices  \(store.payload.lanClients.count)") {
            VStack(alignment: .leading, spacing: 8) {
                ForEach(store.payload.lanClients.prefix(4)) { client in
                    HStack {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(client.hostname)
                                .font(.system(size: 16, weight: .semibold))
                                .foregroundStyle(LuxTheme.text)
                            Text("\(client.ip)  \(client.group)")
                                .font(.system(size: 12))
                                .foregroundStyle(LuxTheme.muted)
                        }
                        Spacer()
                        Text(LuxFormat.bps(client.rxBps))
                            .foregroundStyle(LuxTheme.download)
                        Text(LuxFormat.bps(client.txBps))
                            .foregroundStyle(LuxTheme.upload)
                    }
                    .font(.system(size: 13, weight: .semibold, design: .monospaced))
                }
            }
        }
    }

    private var speedPoints: [ChartPoint] {
        store.payload.speedtest.history.enumerated().map { index, sample in
            ChartPoint(id: "dl-\(index)", label: sample.time ?? "\(index)", value: sample.downloadMbps ?? 0, series: "download")
        }
    }

    private var uploadPoints: [ChartPoint] {
        store.payload.speedtest.history.enumerated().map { index, sample in
            ChartPoint(id: "ul-\(index)", label: sample.time ?? "\(index)", value: sample.uploadMbps ?? 0, series: "upload")
        }
    }

    private var pingPoints: [ChartPoint] {
        store.payload.speedtest.history.enumerated().map { index, sample in
            ChartPoint(id: "ping-\(index)", label: sample.time ?? "\(index)", value: sample.pingMs ?? 0, series: "ping")
        }
    }

    private var jitterPoints: [ChartPoint] {
        store.payload.speedtest.history.enumerated().map { index, sample in
            ChartPoint(id: "jitter-\(index)", label: sample.time ?? "\(index)", value: sample.jitterMs ?? 0, series: "jitter")
        }
    }

    private var domainRows: [NamedBar] {
        let palette = [LuxTheme.violet, LuxTheme.accent, LuxTheme.warn, LuxTheme.magenta, LuxTheme.mint]
        return store.payload.adguard.topBlockedDomains.prefix(5).enumerated().map { index, item in
            NamedBar(name: item.name, value: Double(item.count), tint: palette[index % palette.count])
        }
    }

    private var hourlyPoints: [ChartPoint] {
        store.payload.adguard.hourlyQueries.enumerated().map { index, value in
            ChartPoint(id: "hr-\(index)", label: "\(index)", value: value, series: "queries")
        }
    }
}
