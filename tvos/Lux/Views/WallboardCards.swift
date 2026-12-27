import Charts
import MapKit
import SwiftUI

struct CardHeader: View {
    let title: String
    let accessory: String

    var body: some View {
        HStack {
            Text(title)
                .font(.system(size: 22, weight: .bold))
                .foregroundStyle(LuxTheme.muted)
            Spacer()
            Text(accessory)
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(LuxTheme.accent)
        }
    }
}

struct WanCard: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            CardHeader(title: "WAN and Speedtest", accessory: "valhal \(Formatters.uptime(data.uptime.seconds))")
            HStack(alignment: .firstTextBaseline, spacing: 22) {
                metric("Down", Formatters.mbps(data.speedtest.downloadMbps))
                metric("Up", Formatters.mbps(data.speedtest.uploadMbps))
                metric("Ping", Formatters.ping(data.speedtest.pingMs))
            }
            Chart(data.speedtest.sparkline) { point in
                LineMark(
                    x: .value("Time", point.id),
                    y: .value("Mbps", point.value)
                )
                .foregroundStyle(LuxTheme.accent)
                AreaMark(
                    x: .value("Time", point.id),
                    y: .value("Mbps", point.value)
                )
                .foregroundStyle(LuxTheme.accent.opacity(0.18))
            }
            .chartXAxis(.hidden)
            .chartYAxis(.hidden)
            .frame(maxHeight: .infinity)
        }
    }

    private func metric(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.system(size: 16, weight: .semibold)).foregroundStyle(LuxTheme.muted)
            Text(value).font(.system(size: 28, weight: .bold)).foregroundStyle(LuxTheme.text)
        }
    }
}

struct DnsCard: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            CardHeader(title: "AdGuard DNS", accessory: Formatters.percent(data.adguard.blockPercent))
            HStack(spacing: 12) {
                Chart {
                    SectorMark(angle: .value("Blocked", max(data.adguard.blocked, 0)), innerRadius: .ratio(0.62), angularInset: 1.2)
                        .foregroundStyle(LuxTheme.accent)
                    SectorMark(angle: .value("Allowed", max(data.adguard.allowed, 1)), innerRadius: .ratio(0.62), angularInset: 1.2)
                        .foregroundStyle(LuxTheme.cardAlt)
                }
                .frame(width: 92, height: 92)
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(data.adguard.queries) queries")
                        .foregroundStyle(LuxTheme.text)
                    Text("\(data.adguard.blocked) blocked")
                        .foregroundStyle(LuxTheme.muted)
                    Text(data.adguard.topBlockedDomain.isEmpty ? "No blocked domain" : data.adguard.topBlockedDomain)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(LuxTheme.accent)
                        .lineLimit(2)
                }
                .font(.system(size: 18, weight: .medium))
            }
            Spacer(minLength: 0)
        }
    }
}

struct HostsCard: View {
    let data: DashboardPayload
    private let preferred = ["odin", "heimdall", "loki", "thor", "valhal"]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            CardHeader(title: "Hosts and xyOps", accessory: "\(data.hosts.filter(\.online).count) online")
            ForEach(preferred, id: \.self) { name in
                let host = data.hosts.first(where: { $0.host == name })
                HStack {
                    Text(name)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(LuxTheme.text)
                        .frame(width: 92, alignment: .leading)
                    GeometryReader { geo in
                        let pct = min(max((host?.cpuPercent ?? 0) / 100, 0), 1)
                        ZStack(alignment: .leading) {
                            Capsule().fill(LuxTheme.cardAlt)
                            Capsule().fill(LuxTheme.accent).frame(width: geo.size.width * pct)
                        }
                    }
                    .frame(height: 10)
                    Text(Formatters.percent(host?.cpuPercent))
                        .font(.system(size: 14, weight: .medium, design: .monospaced))
                        .foregroundStyle(LuxTheme.muted)
                        .frame(width: 48, alignment: .trailing)
                }
            }
            Spacer(minLength: 0)
        }
    }
}

struct StreamsCard: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            CardHeader(title: "Tracearr Streams", accessory: "\(data.streams.activeCount) active  \(Formatters.mbps(data.streams.totalMbps))")
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(data.streams.active.prefix(3)) { stream in
                        VStack(alignment: .leading, spacing: 1) {
                            Text(stream.title)
                                .font(.system(size: 18, weight: .semibold))
                                .foregroundStyle(LuxTheme.text)
                                .lineLimit(1)
                            Text("\(stream.user)  \(stream.client)  \(stream.playback)")
                                .font(.system(size: 14))
                                .foregroundStyle(LuxTheme.muted)
                                .lineLimit(1)
                        }
                    }
                    if data.streams.active.isEmpty {
                        Text("No active streams")
                            .foregroundStyle(LuxTheme.muted)
                    }
                    Spacer(minLength: 0)
                }
                StreamMapView(streams: data.streams.active + data.streams.recent, interactive: false)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
            }
        }
    }
}

struct MediaCard: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            CardHeader(title: "Media Pipeline", accessory: data.media.sabnzbd.status)
            row("SABnzbd", "\(data.media.sabnzbd.queueCount) queued  \(data.media.sabnzbd.speed)")
            row("Tdarr", "queue \(data.media.tdarr.queue)  transcoding \(data.media.tdarr.transcoding)")
            row("Seerr", "pending \(data.media.seerr.pending)  approved \(data.media.seerr.approved)")
            row("Sonarr", "queue \(data.media.sonarr.queueCount)")
            row("Radarr", "queue \(data.media.radarr.queueCount)")
            Spacer(minLength: 0)
        }
    }

    private func row(_ name: String, _ value: String) -> some View {
        HStack {
            Text(name).foregroundStyle(LuxTheme.text).font(.system(size: 17, weight: .semibold))
            Spacer()
            Text(value).foregroundStyle(LuxTheme.muted).font(.system(size: 15)).lineLimit(1)
        }
    }
}

struct StorageCard: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            CardHeader(title: "Storage and RAID5", accessory: data.storage.device)
            Text("\(Formatters.tb(data.storage.usedTb)) / \(Formatters.tb(data.storage.totalTb))")
                .font(.system(size: 26, weight: .bold))
                .foregroundStyle(LuxTheme.text)
            GeometryReader { geo in
                let pct = min(max((data.storage.usedPercent ?? 0) / 100, 0), 1)
                ZStack(alignment: .leading) {
                    Capsule().fill(LuxTheme.cardAlt)
                    Capsule().fill(LuxTheme.accent).frame(width: geo.size.width * pct)
                }
            }
            .frame(height: 14)
            Text("RAID \(data.storage.raidLevel)  \(data.storage.raidState)")
                .foregroundStyle(LuxTheme.muted)
            Text("SMART errors \(data.storage.smartErrorCount)")
                .foregroundStyle(data.storage.smartErrorCount == 0 ? LuxTheme.good : LuxTheme.bad)
            if let temp = data.storage.temps.first?.celsius {
                Text(String(format: "Temp %.0f C", temp))
                    .foregroundStyle(LuxTheme.text)
            }
            Spacer(minLength: 0)
        }
        .font(.system(size: 17, weight: .medium))
    }
}

struct DockerCard: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            CardHeader(title: "Docker Containers", accessory: "\(data.containers.healthy) healthy / \(data.containers.total)")
            let items = Array(data.containers.items.prefix(10))
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 5), spacing: 8) {
                ForEach(items) { item in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(item.name)
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(LuxTheme.text)
                            .lineLimit(1)
                        Text(item.healthy ? "healthy" : item.state)
                            .font(.system(size: 12, weight: .medium))
                            .foregroundStyle(item.healthy ? LuxTheme.good : LuxTheme.warn)
                    }
                    .padding(8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(LuxTheme.cardAlt)
                    .clipShape(RoundedRectangle(cornerRadius: 8))
                }
            }
            Spacer(minLength: 0)
        }
    }
}

struct LanCard: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            CardHeader(title: "Top LAN Clients", accessory: "VPN \(data.vpn.state)")
            let top = Array(data.lanClients.prefix(5))
            let peak = max(top.map(\.bytes).max() ?? 1, 1)
            ForEach(top) { client in
                HStack {
                    Text(client.hostname)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(LuxTheme.text)
                        .frame(width: 180, alignment: .leading)
                        .lineLimit(1)
                    GeometryReader { geo in
                        ZStack(alignment: .leading) {
                            Capsule().fill(LuxTheme.cardAlt)
                            Capsule().fill(LuxTheme.accent).frame(width: geo.size.width * CGFloat(client.bytes / peak))
                        }
                    }
                    .frame(height: 10)
                    Text(Formatters.bytes(client.bytes))
                        .font(.system(size: 14, design: .monospaced))
                        .foregroundStyle(LuxTheme.muted)
                        .frame(width: 80, alignment: .trailing)
                }
            }
            Spacer(minLength: 0)
        }
    }
}

struct StreamMapView: View {
    let streams: [StreamItem]
    var interactive: Bool = true

    var body: some View {
        let pins = streams.filter(\.hasCoordinate)
        Map(initialPosition: .region(region(for: pins))) {
            ForEach(pins) { stream in
                Marker(stream.title, coordinate: CLLocationCoordinate2D(latitude: stream.lat ?? 0, longitude: stream.lon ?? 0))
            }
        }
        .mapStyle(.standard)
        .allowsHitTesting(interactive)
    }

    private func region(for pins: [StreamItem]) -> MKCoordinateRegion {
        guard let first = pins.first, let lat = first.lat, let lon = first.lon else {
            return MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 54.0, longitude: -2.5), span: MKCoordinateSpan(latitudeDelta: 8, longitudeDelta: 8))
        }
        let lats = pins.compactMap(\.lat)
        let lons = pins.compactMap(\.lon)
        let minLat = lats.min() ?? lat
        let maxLat = lats.max() ?? lat
        let minLon = lons.min() ?? lon
        let maxLon = lons.max() ?? lon
        return MKCoordinateRegion(
            center: CLLocationCoordinate2D(latitude: (minLat + maxLat) / 2, longitude: (minLon + maxLon) / 2),
            span: MKCoordinateSpan(latitudeDelta: max(1.2, (maxLat - minLat) * 1.6), longitudeDelta: max(1.2, (maxLon - minLon) * 1.6))
        )
    }
}
