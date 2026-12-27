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
                Text("\(store.payload.streams.activeCount) active  \(Formatters.mbps(store.payload.streams.totalMbps))")
                    .foregroundStyle(LuxTheme.good)
            }
            if expandMap {
                StreamMapView(streams: store.payload.streams.active + store.payload.streams.recent, interactive: true)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .onExitCommand { expandMap = false }
            } else {
                GeometryReader { geo in
                    let gap: CGFloat = 14
                    HStack(alignment: .top, spacing: gap) {
                        streamsCard.frame(width: geo.size.width * 0.46)
                        VStack(spacing: gap) {
                            seerrCard
                            pipelineCard
                        }
                        .frame(width: geo.size.width * 0.54 - gap)
                    }
                }
            }
        }
    }

    private var streamsCard: some View {
        SectionCard(title: "Plex streams") {
            VStack(alignment: .leading, spacing: 8) {
                ForEach(store.payload.streams.active.prefix(3)) { stream in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(stream.title).font(.system(size: 18, weight: .semibold)).foregroundStyle(LuxTheme.text).lineLimit(1)
                        Text("\(stream.user)  \(stream.client)  \(stream.status)  \(Formatters.mbps(stream.bitrateMbps))")
                            .font(.system(size: 13))
                            .foregroundStyle(LuxTheme.muted)
                    }
                }
                HStack {
                    ForEach(store.payload.streams.users.prefix(4)) { user in
                        VStack(alignment: .leading) {
                            Text(user.name).foregroundStyle(LuxTheme.text)
                            Text("\(user.plays) plays").foregroundStyle(LuxTheme.muted)
                        }
                        .font(.system(size: 13, weight: .semibold))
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
            HStack {
                MetricColumn(title: "Pending", value: "\(store.payload.media.seerr.pending)", color: LuxTheme.warn)
                MetricColumn(title: "Approved", value: "\(store.payload.media.seerr.approved)", color: LuxTheme.good)
                MetricColumn(title: "Available", value: "\(store.payload.media.seerr.available)", color: LuxTheme.text)
            }
            ForEach(store.payload.media.seerr.requests.prefix(5)) { item in
                HStack {
                    Text(item.title).foregroundStyle(LuxTheme.text).lineLimit(1)
                    Spacer()
                    Text("\(item.requestedBy)  \(item.status)")
                        .foregroundStyle(LuxTheme.muted)
                }
                .font(.system(size: 15, weight: .medium))
            }
        }
    }

    private var pipelineCard: some View {
        SectionCard(title: "Pipeline") {
            row("SABnzbd", "\(store.payload.media.sabnzbd.queueCount) queued  \(store.payload.media.sabnzbd.speed)")
            ForEach(store.payload.media.sabnzbd.downloads.prefix(2)) { item in
                row(item.title, "\(item.status)  \(item.timeleft)")
            }
            row("Tdarr", "workers \(store.payload.media.tdarr.workers)  fps \(store.payload.media.tdarr.fps.map { String(format: "%.0f", $0) } ?? "n/a")  queue \(store.payload.media.tdarr.queue)")
            row("Sonarr", "queue \(store.payload.media.sonarr.queueCount)")
            row("Radarr", "queue \(store.payload.media.radarr.queueCount)")
        }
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
