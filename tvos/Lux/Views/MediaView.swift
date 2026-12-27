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
                    let topH = geo.size.height * 0.46
                    let botH = geo.size.height - topH - gap
                    VStack(spacing: gap) {
                        HStack(alignment: .top, spacing: gap) {
                            streamsCard.frame(width: geo.size.width * 0.50, height: topH)
                            VStack(spacing: gap) {
                                seerrCard
                                pipelineCard
                            }
                            .frame(width: geo.size.width * 0.50 - gap, height: topH)
                        }
                        HStack(spacing: gap) {
                            SectionCard(title: "Stream bitrate") {
                                HorizontalBreakdownChart(title: "", rows: bitrateRows, unitSuffix: " Mbps", emptyLabel: "No active streams")
                            }
                            .frame(width: (geo.size.width - gap) / 2, height: botH)
                            SectionCard(title: "Downloads and users") {
                                downloadsAndUsers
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
                if store.payload.streams.active.isEmpty {
                    Text("Idle  recent streams")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundStyle(LuxTheme.mint)
                    if store.payload.streams.recent.isEmpty {
                        Text("No recent streams")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(LuxTheme.muted)
                    } else {
                        ForEach(store.payload.streams.recent.prefix(4)) { stream in
                            streamCard(stream)
                        }
                    }
                } else {
                    ForEach(store.payload.streams.active.prefix(3)) { stream in
                        streamCard(stream)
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

    private func streamCard(_ stream: StreamItem) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack {
                Text(stream.title)
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(LuxTheme.text)
                    .lineLimit(1)
                Spacer()
                StatusPill(text: playbackBadge(stream), tint: playbackTint(stream))
            }
            Text("\(stream.user)  \(stream.client)  \(locationLabel(stream))  \(LuxFormat.mbps(stream.bitrateMbps))")
                .font(.system(size: 13))
                .foregroundStyle(LuxTheme.muted)
                .lineLimit(1)
            UsageBar(percent: stream.progressPercent, tint: LuxTheme.accent)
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
            row("SABnzbd", sabLabel)
            ForEach(store.payload.media.sabnzbd.downloads.prefix(2)) { item in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(item.title).foregroundStyle(LuxTheme.text).lineLimit(1)
                        Spacer()
                        Text("\(LuxFormat.percent(item.percentage))  \(item.timeleft)")
                            .foregroundStyle(LuxTheme.muted)
                    }
                    .font(.system(size: 13, weight: .semibold))
                    UsageBar(percent: item.percentage, tint: store.payload.media.sabnzbd.paused ? LuxTheme.warn : LuxTheme.violet)
                }
            }
            row("Tdarr", "workers \(store.payload.media.tdarr.workers)  fps \(store.payload.media.tdarr.fps.map { LuxFormat.compactDecimal($0) } ?? "n/a")  queue \(store.payload.media.tdarr.queue)")
            row("Sonarr", "queue \(store.payload.media.sonarr.queueCount)")
            row("Radarr", "queue \(store.payload.media.radarr.queueCount)")
        }
    }

    private var downloadsAndUsers: some View {
        VStack(alignment: .leading, spacing: 10) {
            if store.payload.media.sabnzbd.paused {
                StatusPill(text: "Paused", tint: LuxTheme.warn)
            }
            Text("Remaining \(store.payload.media.sabnzbd.remaining.isEmpty ? "n/a" : store.payload.media.sabnzbd.remaining)")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(LuxTheme.muted)
            ForEach(store.payload.media.sabnzbd.downloads.prefix(3)) { item in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(item.title).foregroundStyle(LuxTheme.text).lineLimit(1)
                        Spacer()
                        Text("\(item.status)  \(LuxFormat.percent(item.percentage))")
                            .foregroundStyle(LuxTheme.muted)
                    }
                    .font(.system(size: 13, weight: .semibold))
                    UsageBar(percent: item.percentage, tint: LuxTheme.violet)
                }
            }
            Text(store.payload.streams.active.isEmpty ? "Top users  idle" : "Top users")
                .font(.system(size: store.payload.streams.active.isEmpty ? 16 : 13, weight: .bold))
                .foregroundStyle(store.payload.streams.active.isEmpty ? LuxTheme.text : LuxTheme.muted)
            HorizontalBreakdownChart(
                title: "",
                rows: store.payload.streams.users.prefix(store.payload.streams.active.isEmpty ? 8 : 4).enumerated().map { index, user in
                    NamedBar(name: user.name, value: Double(user.plays), tint: [LuxTheme.accent, LuxTheme.violet, LuxTheme.mint, LuxTheme.warn][index % 4])
                },
                emptyLabel: "No user stats"
            )
        }
    }

    private var bitrateRows: [NamedBar] {
        let active = ChartSeries.bitrateSamples(store.payload.streams.active, prefix: "bitrate")
        if !active.isEmpty { return active }
        return ChartSeries.bitrateSamples(Array(store.payload.streams.recent.prefix(8)), prefix: "bitrate")
    }

    private var sabLabel: String {
        let paused = store.payload.media.sabnzbd.paused ? "paused" : store.payload.media.sabnzbd.status
        return "\(store.payload.media.sabnzbd.queueCount) queued  \(store.payload.media.sabnzbd.speed)  \(paused)"
    }

    private func playbackBadge(_ stream: StreamItem) -> String {
        let value = stream.playback.lowercased()
        if value.contains("transcode") { return "Transcode" }
        if value.contains("direct") { return "Direct" }
        if value.contains("pause") { return "Paused" }
        return stream.playback.isEmpty ? stream.status : stream.playback
    }

    private func playbackTint(_ stream: StreamItem) -> Color {
        let value = stream.playback.lowercased()
        if value.contains("transcode") { return LuxTheme.warn }
        if value.contains("pause") { return LuxTheme.violet }
        return LuxTheme.mint
    }

    private func locationLabel(_ stream: StreamItem) -> String {
        let parts = [stream.city, stream.country].filter { !$0.isEmpty }
        return parts.isEmpty ? "Unknown location" : parts.joined(separator: ", ")
    }

    private func row(_ name: String, _ value: String) -> some View {
        HStack {
            Text(name).foregroundStyle(LuxTheme.text)
            Spacer()
            Text(value).foregroundStyle(LuxTheme.muted).lineLimit(1)
        }
        .font(.system(size: 15, weight: .semibold))
    }
}
