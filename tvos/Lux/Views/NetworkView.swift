import Charts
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
                let gap: CGFloat = 14
                let topH = geo.size.height * 0.54
                let botH = geo.size.height - topH - gap
                VStack(spacing: gap) {
                    HStack(spacing: gap) {
                        wanCard.frame(width: geo.size.width * 0.60, height: topH)
                        devicesCard.frame(width: geo.size.width * 0.40 - gap, height: topH)
                    }
                    adguardCard.frame(height: botH)
                }
            }
        }
    }

    private var wanCard: some View {
        SectionCard(title: "Live WAN and Sleipnir") {
            HStack(spacing: 28) {
                MetricColumn(title: "download", value: Formatters.bps(store.payload.wan.rxBps), color: LuxTheme.download, valueSize: 24)
                MetricColumn(title: "upload", value: Formatters.bps(store.payload.wan.txBps), color: LuxTheme.upload, valueSize: 24)
                MetricColumn(title: "Speed down", value: Formatters.mbps(store.payload.speedtest.downloadMbps), color: LuxTheme.download, valueSize: 24)
                MetricColumn(title: "Speed up", value: Formatters.mbps(store.payload.speedtest.uploadMbps), color: LuxTheme.upload, valueSize: 24)
                MetricColumn(title: "UDP RTT", value: Formatters.ping(store.payload.speedtest.pingMs), color: LuxTheme.text, valueSize: 24)
            }
            Chart {
                ForEach(store.payload.speedtest.history) { sample in
                    LineMark(x: .value("Time", sample.id), y: .value("Download", sample.downloadMbps ?? 0))
                        .foregroundStyle(LuxTheme.download)
                    LineMark(x: .value("Time", sample.id), y: .value("Upload", sample.uploadMbps ?? 0))
                        .foregroundStyle(LuxTheme.upload)
                    LineMark(x: .value("Time", sample.id), y: .value("Ping", sample.pingMs ?? 0))
                        .foregroundStyle(LuxTheme.steal)
                }
            }
            .chartXAxis(.hidden)
            .frame(maxHeight: .infinity)
        }
    }

    private var devicesCard: some View {
        SectionCard(title: "Connected Devices  \(store.payload.lanClients.count)") {
            VStack(alignment: .leading, spacing: 10) {
                ForEach(store.payload.lanClients.prefix(8)) { client in
                    HStack {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(client.hostname)
                                .font(.system(size: 17, weight: .semibold))
                                .foregroundStyle(LuxTheme.text)
                            Text("\(client.ip)  \(client.group)  \(client.band)")
                                .font(.system(size: 13))
                                .foregroundStyle(LuxTheme.muted)
                        }
                        Spacer()
                        Text(Formatters.bps(client.rxBps))
                            .foregroundStyle(LuxTheme.download)
                        Text(Formatters.bps(client.txBps))
                            .foregroundStyle(LuxTheme.upload)
                    }
                    .font(.system(size: 14, weight: .semibold, design: .monospaced))
                }
            }
        }
    }

    private var adguardCard: some View {
        SectionCard(title: "AdGuard DNS") {
            HStack(alignment: .top, spacing: 22) {
                VStack {
                    DonutGauge(percent: store.payload.adguard.blockRatePct, tint: LuxTheme.accent, size: 128)
                    Text("\(store.payload.adguard.queries) queries")
                        .foregroundStyle(LuxTheme.text)
                    Text("\(store.payload.adguard.blocked) blocked")
                        .foregroundStyle(LuxTheme.muted)
                    Text(String(format: "%.1f ms", store.payload.adguard.avgProcessingMs ?? 0))
                        .foregroundStyle(LuxTheme.muted)
                }
                .font(.system(size: 15, weight: .semibold))
                Chart(hourlyPoints) { point in
                    BarMark(x: .value("Hour", point.hour), y: .value("Queries", point.queries))
                        .foregroundStyle(LuxTheme.good.opacity(0.7))
                    LineMark(x: .value("Hour", point.hour), y: .value("Blocked", point.blocked))
                        .foregroundStyle(LuxTheme.accent)
                }
                .frame(maxWidth: .infinity)
                VStack(alignment: .leading, spacing: 8) {
                    Text("Top blocked")
                        .foregroundStyle(LuxTheme.muted)
                    ForEach(store.payload.adguard.topBlockedDomains.prefix(6)) { item in
                        HStack {
                            Text(item.name).lineLimit(1)
                            Spacer()
                            Text("\(item.count)")
                        }
                        .font(.system(size: 15, weight: .medium))
                        .foregroundStyle(LuxTheme.text)
                    }
                }
                .frame(width: 340)
            }
        }
    }

    private var hourlyPoints: [HourlyPoint] {
        let queries = store.payload.adguard.hourlyQueries
        let blocked = store.payload.adguard.hourlyBlocked
        return queries.enumerated().map { index, value in
            HourlyPoint(hour: index, queries: value, blocked: blocked.indices.contains(index) ? blocked[index] : 0)
        }
    }
}
