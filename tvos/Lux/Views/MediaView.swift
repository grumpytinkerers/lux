import Charts
import SwiftUI

struct MediaSectionView: View {
    @EnvironmentObject private var store: WallboardStore
    @State private var expandMap = false
    @FocusState private var mapFocused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Media")
                    .font(.system(size: 32, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text("\(store.payload.streams.activeCount) active  \(LuxFormat.mbps(store.payload.streams.totalMbps))")
                    .foregroundStyle(LuxTheme.mint)
            }
            if expandMap && hasGeoPins {
                StreamMapView(streams: mappedStreams, interactive: true)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .onExitCommand { expandMap = false }
            } else {
                GeometryReader { geo in
                    let gap: CGFloat = 12
                    let topH = geo.size.height * 0.26
                    let midH = geo.size.height * 0.34
                    let botH = geo.size.height - topH - midH - gap * 2
                    VStack(spacing: gap) {
                        HStack(spacing: gap) {
                            plexLibraryCard.frame(width: (geo.size.width - gap * 3) / 4, height: topH)
                            seerrCard.frame(width: (geo.size.width - gap * 3) / 4, height: topH)
                            pipelineCard.frame(width: (geo.size.width - gap * 3) / 4, height: topH)
                            playbackMixCard.frame(width: (geo.size.width - gap * 3) / 4, height: topH)
                        }
                        HStack(spacing: gap) {
                            playActivityCard.frame(width: (geo.size.width - gap) / 2, height: midH)
                            topUsersCard.frame(width: (geo.size.width - gap) / 2, height: midH)
                        }
                        HStack(spacing: gap) {
                            nowPlayingCard.frame(width: (geo.size.width - gap) / 2, height: botH)
                            requestsAndUpcomingCard.frame(width: (geo.size.width - gap) / 2, height: botH)
                        }
                    }
                }
            }
        }
    }

    private var mappedStreams: [StreamItem] {
        store.payload.streams.active + store.payload.streams.recent
    }

    private var hasGeoPins: Bool {
        mappedStreams.contains(where: \.hasCoordinate)
    }

    private var plexLibraryCard: some View {
        SectionCard(title: "Plex library") {
            HStack(spacing: 10) {
                libraryPill(symbol: "film", label: "Movies", value: store.payload.media.plex.movies)
                libraryPill(symbol: "tv", label: "Shows", value: store.payload.media.plex.shows)
                libraryPill(symbol: "play.rectangle", label: "Episodes", value: store.payload.media.plex.episodes)
            }
            Text("\(store.payload.media.plex.music) music  \(store.payload.media.plex.totalItems) items")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(LuxTheme.muted)
        }
    }

    private func libraryPill(symbol: String, label: String, value: Int) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 6) {
                Image(systemName: symbol)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(LuxTheme.accent)
                Text(label)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
            }
            Text(LuxFormat.grouped(value))
                .font(.system(size: 26, weight: .bold, design: .rounded))
                .foregroundStyle(LuxTheme.text)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var seerrCard: some View {
        SectionCard(title: "Seerr requests") {
            SegmentedMixBar(parts: [
                MixPart(name: "Available", value: store.payload.media.seerr.available, tint: LuxTheme.mint),
                MixPart(name: "Approved", value: store.payload.media.seerr.approved, tint: LuxTheme.accent),
                MixPart(name: "Processing", value: store.payload.media.seerr.processing, tint: LuxTheme.violet),
                MixPart(name: "Pending", value: store.payload.media.seerr.pending, tint: LuxTheme.warn),
            ])
            HStack(spacing: 14) {
                MetricColumn(title: "Available", value: "\(store.payload.media.seerr.available)", color: LuxTheme.mint, valueSize: 18)
                MetricColumn(title: "Pending", value: "\(store.payload.media.seerr.pending)", color: LuxTheme.warn, valueSize: 18)
                MetricColumn(title: "Movie / TV", value: "\(store.payload.media.seerr.movie) / \(store.payload.media.seerr.tv)", color: LuxTheme.text, valueSize: 18)
            }
        }
    }

    private var pipelineCard: some View {
        SectionCard(title: "Download pipeline") {
            HStack(spacing: 8) {
                StatusPill(
                    text: store.payload.media.sabnzbd.paused ? "Paused" : (store.payload.media.sabnzbd.status.isEmpty ? "Idle" : store.payload.media.sabnzbd.status),
                    tint: store.payload.media.sabnzbd.paused ? LuxTheme.warn : LuxTheme.mint
                )
                StatusPill(text: store.payload.media.sabnzbd.speed.isEmpty ? "0" : store.payload.media.sabnzbd.speed, tint: LuxTheme.accent)
                StatusPill(text: "\(store.payload.media.sabnzbd.queueCount) queued", tint: LuxTheme.violet)
            }
            HStack(spacing: 12) {
                MetricColumn(title: "Today", value: sizeLabel(store.payload.media.sabnzbd.daySize), color: LuxTheme.text, valueSize: 16)
                MetricColumn(title: "Week", value: sizeLabel(store.payload.media.sabnzbd.weekSize), color: LuxTheme.text, valueSize: 16)
                MetricColumn(title: "Month", value: sizeLabel(store.payload.media.sabnzbd.monthSize), color: LuxTheme.text, valueSize: 16)
                MetricColumn(title: "NAS free", value: nasFree, color: LuxTheme.mint, valueSize: 16)
            }
            Text("Sonarr \(store.payload.media.sonarr.seriesCount)  Radarr \(store.payload.media.radarr.movieCount)  Tdarr \(store.payload.media.tdarr.queue)")
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(LuxTheme.muted)
        }
    }

    private var playbackMixCard: some View {
        let mix = store.payload.media.playbackMix.total > 0 ? store.payload.media.playbackMix : store.payload.media.tracearr.streamMix
        let direct = mix.directPlay + mix.directStream
        let percent = mix.total > 0 ? (Double(direct) / Double(mix.total)) * 100 : 0
        return SectionCard(title: "Playback mix 14d  Tracearr") {
            HStack(spacing: 14) {
                DonutGauge(percent: percent, tint: LuxTheme.mint, size: 92)
                VStack(alignment: .leading, spacing: 6) {
                    MetricColumn(title: "Direct play", value: "\(mix.directPlay)", color: LuxTheme.mint, valueSize: 18)
                    MetricColumn(title: "Transcode", value: "\(mix.transcode)", color: LuxTheme.warn, valueSize: 18)
                    StatusPill(text: "\(store.payload.streams.activeCount) active", tint: LuxTheme.accent)
                }
            }
        }
    }

    private var playActivityCard: some View {
        SectionCard(title: "14-day play activity  Tracearr") {
            PlayActivityChart(days: playDays)
        }
    }

    private var topUsersCard: some View {
        SectionCard(title: store.payload.streams.active.isEmpty ? "Top Plex users  idle  Tracearr" : "Top Plex users  Tracearr") {
            HorizontalBreakdownChart(
                title: "",
                rows: userRows,
                emptyLabel: "No Tracearr user stats"
            )
        }
    }

    private var nowPlayingCard: some View {
        let idle = store.payload.streams.active.isEmpty
        let shown = idle ? Array(store.payload.streams.recent.prefix(6)) : Array(store.payload.streams.active.prefix(6))
        return SectionCard(title: idle ? "Recently watched  Tracearr" : "Now playing  Tracearr") {
            VStack(alignment: .leading, spacing: 8) {
                if shown.isEmpty {
                    Text("No recent playback")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(LuxTheme.muted)
                    Text("Waiting for the next Tracearr session.")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(LuxTheme.muted)
                } else {
                    ForEach(shown) { stream in
                        streamCard(stream)
                    }
                }
                if hasGeoPins {
                    Button {
                        expandMap = true
                    } label: {
                        StreamMapView(streams: mappedStreams, interactive: false)
                            .frame(height: 72)
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                    }
                    .buttonStyle(WallboardCardStyle())
                    .focused($mapFocused)
                }
            }
        }
    }

    private var requestsAndUpcomingCard: some View {
        SectionCard(title: "Requests and upcoming") {
            VStack(alignment: .leading, spacing: 8) {
                ForEach(store.payload.media.seerr.requests.prefix(5)) { item in
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.title)
                                .font(.system(size: 15, weight: .semibold))
                                .foregroundStyle(LuxTheme.text)
                                .lineLimit(1)
                            Text("\(item.requestedBy)  \(item.mediaType)")
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundStyle(LuxTheme.muted)
                        }
                        Spacer()
                        StatusPill(text: item.status, tint: seerrTint(item.status))
                    }
                }
                Text("Upcoming 7 days")
                    .font(.system(size: 13, weight: .bold))
                    .foregroundStyle(LuxTheme.muted)
                ForEach(upcomingItems.prefix(4)) { item in
                    HStack {
                        Text(item.title)
                            .foregroundStyle(LuxTheme.text)
                            .lineLimit(1)
                        Spacer()
                        Text("\(shortDate(item.date))  \(item.subtitle)")
                            .foregroundStyle(LuxTheme.muted)
                            .lineLimit(1)
                    }
                    .font(.system(size: 14, weight: .semibold))
                }
                if upcomingItems.isEmpty {
                    Text("No upcoming releases")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(LuxTheme.muted)
                }
            }
        }
    }

    private var upcomingItems: [UpcomingItem] {
        if !store.payload.media.upcoming.isEmpty { return store.payload.media.upcoming }
        return store.payload.media.sonarr.upcoming + store.payload.media.radarr.upcoming
    }

    private var playDays: [PlayDay] {
        if !store.payload.media.dailyPlays.isEmpty { return store.payload.media.dailyPlays }
        if !store.payload.media.tracearr.dailyPlays.isEmpty { return store.payload.media.tracearr.dailyPlays }
        return store.payload.media.tracearr.playsByDate
    }

    private var userRows: [NamedBar] {
        let palette = [LuxTheme.accent, LuxTheme.violet, LuxTheme.mint, LuxTheme.warn, LuxTheme.magenta]
        let users = store.payload.streams.users.isEmpty ? store.payload.media.tracearr.users : store.payload.streams.users
        return users.prefix(6).enumerated().map { index, user in
            NamedBar(name: "\(user.name)  \(hoursLabel(user.duration))", value: Double(user.plays), tint: palette[index % palette.count])
        }
    }

    private func geoLabel(_ stream: StreamItem) -> String {
        let parts = [stream.city, stream.country].filter { !$0.isEmpty }
        return parts.isEmpty ? "" : "  \(parts.joined(separator: ", "))"
    }

    private var nasFree: String {
        let value = store.payload.media.sabnzbd.diskspaceGb ?? store.payload.media.sabnzbd.diskspace1
        guard let value else { return "n/a" }
        return "\(LuxFormat.compactDecimal(value)) GB"
    }

    private func streamCard(_ stream: StreamItem) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack {
                Text(stream.title)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(LuxTheme.text)
                    .lineLimit(1)
                Spacer()
                StatusPill(text: playbackBadge(stream), tint: playbackTint(stream))
            }
            Text("\(stream.user)  \(stream.client)  \(LuxFormat.mbps(stream.bitrateMbps))\(geoLabel(stream))")
                .font(.system(size: 12))
                .foregroundStyle(LuxTheme.muted)
                .lineLimit(1)
            UsageBar(percent: stream.progressPercent, tint: LuxTheme.accent)
        }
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

    private func seerrTint(_ status: String) -> Color {
        switch status.lowercased() {
        case "pending": return LuxTheme.warn
        case "processing": return LuxTheme.violet
        case "approved": return LuxTheme.accent
        case "available", "completed": return LuxTheme.mint
        default: return LuxTheme.magenta
        }
    }

    private func sizeLabel(_ value: String) -> String {
        value.isEmpty ? "n/a" : value
    }

    private func hoursLabel(_ seconds: Double) -> String {
        "\(LuxFormat.compactDecimal(seconds / 3600)) h"
    }

    private func shortDate(_ value: String) -> String {
        if value.count >= 10 { return String(value.dropFirst(5).prefix(5)) }
        return value
    }
}

private struct MixPart: Identifiable {
    var name: String
    var value: Int
    var tint: Color
    var id: String { name }
}

private struct SegmentedMixBar: View {
    let parts: [MixPart]

    var body: some View {
        let total = max(parts.reduce(0) { $0 + $1.value }, 1)
        GeometryReader { geo in
            HStack(spacing: 0) {
                ForEach(parts) { part in
                    if part.value > 0 {
                        Rectangle()
                            .fill(part.tint)
                            .frame(width: geo.size.width * CGFloat(part.value) / CGFloat(total))
                    }
                }
            }
        }
        .frame(height: 12)
        .background(LuxTheme.cardAlt)
        .clipShape(Capsule())
    }
}

private struct PlayActivityChart: View {
    let days: [PlayDay]

    var body: some View {
        if days.isEmpty {
            ChartEmptyState()
        } else {
            VStack(alignment: .leading, spacing: 8) {
                SeriesLegend(items: [("Movies", LuxTheme.accent), ("TV", LuxTheme.violet)])
                Chart {
                    ForEach(days) { day in
                        BarMark(
                            x: .value("Date", shortLabel(day.date)),
                            y: .value("Plays", day.movies)
                        )
                        .foregroundStyle(by: .value("Kind", "Movies"))
                        .cornerRadius(4)
                        BarMark(
                            x: .value("Date", shortLabel(day.date)),
                            y: .value("Plays", day.tv)
                        )
                        .foregroundStyle(by: .value("Kind", "TV"))
                        .cornerRadius(4)
                    }
                }
                .chartForegroundStyleScale([
                    "Movies": LuxTheme.accent,
                    "TV": LuxTheme.violet,
                ])
                .chartYScale(domain: 0...Double(max(days.map { $0.movies + $0.tv }.max() ?? 1, 1)))
                .chartXAxis {
                    AxisMarks { value in
                        AxisValueLabel {
                            if let label = value.as(String.self) {
                                Text(label)
                                    .font(.system(size: 10, weight: .semibold))
                                    .foregroundStyle(LuxTheme.muted)
                            }
                        }
                    }
                }
                .chartYAxis {
                    AxisMarks(position: .leading) { value in
                        AxisValueLabel {
                            if let number = value.as(Double.self) {
                                Text(LuxFormat.compactDecimal(number))
                                    .font(.system(size: 11, weight: .semibold))
                                    .foregroundStyle(LuxTheme.muted)
                            }
                        }
                    }
                }
                .chartLegend(.hidden)
            }
        }
    }

    private func shortLabel(_ value: String) -> String {
        if value.count >= 10 { return String(value.dropFirst(5).prefix(5)) }
        return value
    }
}
