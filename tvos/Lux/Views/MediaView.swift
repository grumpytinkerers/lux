import SwiftUI

struct MediaSectionView: View {
    @EnvironmentObject private var store: WallboardStore
    @State private var expandMap = false

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Media")
                    .font(.system(size: 32, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text("\(store.payload.streams.activeCount) active  \(LuxFormat.mbps(store.payload.streams.totalMbps))")
                    .foregroundStyle(LuxTheme.mint)
            }
            if expandMap {
                StreamMapView(streams: store.payload.streams.active + store.payload.streams.recent, interactive: true)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .onExitCommand { expandMap = false }
            } else {
                GeometryReader { geo in
                    let gap: CGFloat = 12
                    let topH = geo.size.height * 0.42
                    let botH = geo.size.height - topH - gap
                    VStack(spacing: gap) {
                        HStack(alignment: .top, spacing: gap) {
                            streamsCard.frame(width: geo.size.width * 0.48, height: topH)
                            VStack(spacing: gap) {
                                seerrCard
                                pipelineCard
                            }
                            .frame(width: geo.size.width * 0.52 - gap, height: topH)
                        }
                        HStack(spacing: gap) {
                            SectionCard(title: "Stream bitrate") {
                                AreaTrendChart(
                                    title: "Active streams",
                                    metric: LuxFormat.mbps(store.payload.streams.totalMbps),
                                    points: bitratePoints,
                                    tint: LuxTheme.accent
                                )
                            }
                            .frame(width: (geo.size.width - gap) / 2, height: botH)
                            SectionCard(title: "Pipeline") {
                                HorizontalBreakdownChart(title: "Queue breakdown", rows: pipelineRows)
                            }
                            .frame(width: (geo.size.width - gap) / 2, height: botH)
                        }
                    }
                }
            }
        }
    }

    private var streamsCard: some View {
        SectionCard(title: "Plex streams") {
            VStack(alignment: .leading, spacing: 10) {
                ForEach(store.payload.streams.active.prefix(3)) { stream in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(stream.title).font(.system(size: 20, weight: .semibold)).foregroundStyle(LuxTheme.text).lineLimit(1)
                        Text("\(stream.user)  \(stream.client)  \(stream.status)  \(LuxFormat.mbps(stream.bitrateMbps))")
                            .font(.system(size: 14))
                            .foregroundStyle(LuxTheme.muted)
                    }
                }
                Button {
                    expandMap = true
                } label: {
                    StreamMapView(streams: store.payload.streams.active + store.payload.streams.recent, interactive: false)
                        .frame(maxHeight: .infinity)
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                }
                .buttonStyle(WallboardCardStyle())
            }
        }
    }

    private var seerrCard: some View {
        SectionCard(title: "Seerr requests") {
            HStack(spacing: 28) {
                MetricColumn(title: "Pending", value: "\(store.payload.media.seerr.pending)", color: LuxTheme.warn, valueSize: 24)
                MetricColumn(title: "Approved", value: "\(store.payload.media.seerr.approved)", color: LuxTheme.mint, valueSize: 24)
                MetricColumn(title: "Available", value: "\(store.payload.media.seerr.available)", color: LuxTheme.text, valueSize: 24)
            }
            ForEach(store.payload.media.seerr.requests.prefix(3)) { item in
                HStack {
                    Text(item.title).foregroundStyle(LuxTheme.text).lineLimit(1)
                    Spacer()
                    Text("\(item.requestedBy)  \(item.status)")
                        .foregroundStyle(LuxTheme.muted)
                }
                .font(.system(size: 16, weight: .medium))
            }
        }
    }

    private var pipelineCard: some View {
        SectionCard(title: "Ingest") {
            row("SABnzbd", "\(store.payload.media.sabnzbd.queueCount) queued  \(store.payload.media.sabnzbd.speed)")
            row("Tdarr", "workers \(store.payload.media.tdarr.workers)  fps \(store.payload.media.tdarr.fps.map { LuxFormat.compactDecimal($0) } ?? "n/a")  queue \(store.payload.media.tdarr.queue)")
            row("Sonarr", "queue \(store.payload.media.sonarr.queueCount)")
            row("Radarr", "queue \(store.payload.media.radarr.queueCount)")
        }
    }

    private var bitratePoints: [ChartPoint] {
        let active = store.payload.streams.active.enumerated().map { index, stream in
            ChartPoint(id: "br-\(index)", label: stream.title, value: stream.bitrateMbps ?? 0, series: "bitrate")
        }
        if !active.isEmpty { return active }
        return store.payload.streams.recent.prefix(8).enumerated().map { index, stream in
            ChartPoint(id: "rr-\(index)", label: stream.title, value: stream.bitrateMbps ?? 0, series: "bitrate")
        }
    }

    private var pipelineRows: [NamedBar] {
        [
            NamedBar(name: "SABnzbd", value: Double(store.payload.media.sabnzbd.queueCount), tint: LuxTheme.violet),
            NamedBar(name: "Tdarr", value: Double(store.payload.media.tdarr.queue), tint: LuxTheme.accent),
            NamedBar(name: "Sonarr", value: Double(store.payload.media.sonarr.queueCount), tint: LuxTheme.warn),
            NamedBar(name: "Radarr", value: Double(store.payload.media.radarr.queueCount), tint: LuxTheme.magenta),
            NamedBar(name: "Seerr", value: Double(store.payload.media.seerr.pending), tint: LuxTheme.mint),
        ]
    }

    private func row(_ name: String, _ value: String) -> some View {
        HStack {
            Text(name).foregroundStyle(LuxTheme.text)
            Spacer()
            Text(value).foregroundStyle(LuxTheme.muted).lineLimit(1)
        }
        .font(.system(size: 16, weight: .semibold))
    }
}
