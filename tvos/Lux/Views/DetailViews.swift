import Charts
import MapKit
import SwiftUI

struct DetailHostView: View {
    let card: WallboardCard
    @EnvironmentObject private var store: WallboardStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack {
            LuxTheme.background.ignoresSafeArea()
            VStack(alignment: .leading, spacing: 18) {
                HStack {
                    Text(title)
                        .font(.system(size: 40, weight: .bold))
                        .foregroundStyle(LuxTheme.text)
                    Spacer()
                    Text("Press Menu to return")
                        .foregroundStyle(LuxTheme.muted)
                }
                content
                Spacer(minLength: 0)
            }
            .padding(48)
        }
        .onExitCommand { dismiss() }
    }

    private var title: String {
        switch card {
        case .wan: return "WAN and Speedtest"
        case .dns: return "AdGuard DNS"
        case .hosts: return "Hosts and xyOps"
        case .streams: return "Tracearr Streams"
        case .media: return "Media Pipeline"
        case .storage: return "Storage and RAID5"
        case .docker: return "Docker Containers"
        case .lan: return "LAN Clients"
        }
    }

    @ViewBuilder
    private var content: some View {
        switch card {
        case .wan: WanDetailView(data: store.payload)
        case .dns: DnsDetailView(data: store.payload)
        case .hosts: HostsDetailView(data: store.payload)
        case .streams: StreamsDetailView(data: store.payload)
        case .media: MediaDetailView(data: store.payload)
        case .storage: StorageDetailView(data: store.payload)
        case .docker: DockerDetailView(data: store.payload)
        case .lan: LanDetailView(data: store.payload)
        }
    }
}

struct WanDetailView: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 28) {
                labeled("Download", Formatters.mbps(data.speedtest.downloadMbps))
                labeled("Upload", Formatters.mbps(data.speedtest.uploadMbps))
                labeled("Ping", Formatters.ping(data.speedtest.pingMs))
                labeled("valhal uptime", Formatters.uptime(data.uptime.seconds))
            }
            Text("Speedtest history")
                .font(.system(size: 24, weight: .semibold))
                .foregroundStyle(LuxTheme.muted)
            Chart(data.speedtest.history) { sample in
                LineMark(x: .value("Time", sample.id), y: .value("Download", sample.downloadMbps ?? 0))
                    .foregroundStyle(LuxTheme.accent)
                LineMark(x: .value("Time", sample.id), y: .value("Upload", sample.uploadMbps ?? 0))
                    .foregroundStyle(LuxTheme.good)
            }
            .frame(height: 220)
            Text("WAN RX / TX")
                .font(.system(size: 24, weight: .semibold))
                .foregroundStyle(LuxTheme.muted)
            Chart(data.wan.rxHistory) { point in
                LineMark(x: .value("Time", point.id), y: .value("RX", point.value))
                    .foregroundStyle(LuxTheme.accent)
            }
            .frame(height: 160)
            Chart(data.wan.txHistory) { point in
                LineMark(x: .value("Time", point.id), y: .value("TX", point.value))
                    .foregroundStyle(LuxTheme.good)
            }
            .frame(height: 160)
        }
    }

    private func labeled(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading) {
            Text(title).foregroundStyle(LuxTheme.muted)
            Text(value).font(.system(size: 28, weight: .bold)).foregroundStyle(LuxTheme.text)
        }
    }
}

struct DnsDetailView: View {
    let data: DashboardPayload

    var body: some View {
        HStack(alignment: .top, spacing: 32) {
            VStack(alignment: .leading, spacing: 12) {
                Text("Allowed \(data.adguard.allowed)")
                Text("Blocked \(data.adguard.blocked)")
                Text("Queries \(data.adguard.queries)")
                Text("Block rate \(Formatters.percent(data.adguard.blockPercent))")
                Chart {
                    SectorMark(angle: .value("Blocked", max(data.adguard.blocked, 0)), innerRadius: .ratio(0.55))
                        .foregroundStyle(LuxTheme.accent)
                    SectorMark(angle: .value("Allowed", max(data.adguard.allowed, 1)), innerRadius: .ratio(0.55))
                        .foregroundStyle(LuxTheme.good)
                }
                .frame(width: 260, height: 260)
            }
            .font(.system(size: 24, weight: .semibold))
            .foregroundStyle(LuxTheme.text)
            VStack(alignment: .leading, spacing: 10) {
                Text("Top blocked domains")
                    .font(.system(size: 24, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
                let peak = max(data.adguard.topBlocked.map(\.count).max() ?? 1, 1)
                ForEach(data.adguard.topBlocked) { item in
                    HStack {
                        Text(item.name).frame(width: 420, alignment: .leading).lineLimit(1)
                        GeometryReader { geo in
                            ZStack(alignment: .leading) {
                                Capsule().fill(LuxTheme.cardAlt)
                                Capsule().fill(LuxTheme.accent).frame(width: geo.size.width * CGFloat(item.count) / CGFloat(peak))
                            }
                        }
                        .frame(height: 16)
                        Text("\(item.count)").frame(width: 70, alignment: .trailing)
                    }
                    .font(.system(size: 20))
                    .foregroundStyle(LuxTheme.text)
                }
            }
        }
    }
}

struct HostsDetailView: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            ForEach(data.hosts) { host in
                HStack {
                    Text(host.host).frame(width: 180, alignment: .leading)
                    Text(host.online ? "online" : "offline").frame(width: 120, alignment: .leading)
                    Text("CPU \(Formatters.percent(host.cpuPercent))").frame(width: 140, alignment: .leading)
                    Text("MEM \(Formatters.percent(host.memPercent))").frame(width: 140, alignment: .leading)
                    Text("Load \(host.load1.map { String(format: "%.2f", $0) } ?? "n/a")").frame(width: 140, alignment: .leading)
                    Text(Formatters.uptime(host.uptimeSeconds))
                    Spacer()
                }
                .font(.system(size: 22, weight: .medium))
                .foregroundStyle(LuxTheme.text)
                .padding(.vertical, 6)
            }
            Text("Active xyOps alerts")
                .font(.system(size: 24, weight: .semibold))
                .foregroundStyle(LuxTheme.muted)
            if data.xyops.alerts.filter(\.active).isEmpty {
                Text("No active alerts").foregroundStyle(LuxTheme.good)
            } else {
                ForEach(data.xyops.alerts.filter(\.active)) { alert in
                    Text("\(alert.host)  \(alert.title)  \(alert.message)")
                        .foregroundStyle(LuxTheme.warn)
                        .font(.system(size: 22))
                }
            }
        }
    }
}

struct StreamsDetailView: View {
    let data: DashboardPayload
    @State private var selected: StreamItem?

    var body: some View {
        HStack(alignment: .top, spacing: 20) {
            StreamMapView(streams: data.streams.active + data.streams.recent, interactive: true)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .clipShape(RoundedRectangle(cornerRadius: 16))
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    ForEach(data.streams.active + data.streams.recent) { stream in
                        Button {
                            selected = stream
                        } label: {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(stream.title).font(.system(size: 22, weight: .semibold))
                                Text("\(stream.user)  \(stream.client)  \(stream.playback)  \(Formatters.mbps(stream.bitrateMbps))")
                                    .foregroundStyle(LuxTheme.muted)
                                if !stream.city.isEmpty {
                                    Text("\(stream.city), \(stream.country)").foregroundStyle(LuxTheme.accent)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .buttonStyle(WallboardCardStyle())
                    }
                    if let selected {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Selected stream").foregroundStyle(LuxTheme.muted)
                            Text(selected.title).font(.system(size: 26, weight: .bold))
                            Text("User \(selected.user)")
                            Text("Client \(selected.client)")
                            Text("Playback \(selected.playback)")
                            Text("Bitrate \(Formatters.mbps(selected.bitrateMbps))")
                            Text("Progress \(Formatters.percent(selected.progressPercent))")
                        }
                        .foregroundStyle(LuxTheme.text)
                        .padding(.top, 8)
                    }
                }
            }
            .frame(width: 520)
        }
    }
}

struct MediaDetailView: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            row("SABnzbd", "\(data.media.sabnzbd.status)  \(data.media.sabnzbd.speed)  queue \(data.media.sabnzbd.queueCount)  left \(data.media.sabnzbd.remaining)")
            row("Tdarr", "queue \(data.media.tdarr.queue)  transcoding \(data.media.tdarr.transcoding)")
            row("Seerr", "pending \(data.media.seerr.pending)  approved \(data.media.seerr.approved)  processing \(data.media.seerr.processing)  available \(data.media.seerr.available)")
            Text("Sonarr queue").foregroundStyle(LuxTheme.muted).font(.system(size: 22, weight: .semibold))
            ForEach(data.media.sonarr.items) { item in
                row(item.title, item.status)
            }
            Text("Radarr queue").foregroundStyle(LuxTheme.muted).font(.system(size: 22, weight: .semibold))
            ForEach(data.media.radarr.items) { item in
                row(item.title, item.status)
            }
        }
    }

    private func row(_ name: String, _ value: String) -> some View {
        HStack {
            Text(name).font(.system(size: 24, weight: .semibold)).foregroundStyle(LuxTheme.text)
            Spacer()
            Text(value).font(.system(size: 22)).foregroundStyle(LuxTheme.muted)
        }
    }
}

struct StorageDetailView: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("\(data.storage.device)  \(data.storage.raidLevel)  \(data.storage.raidState)")
                .font(.system(size: 28, weight: .bold))
                .foregroundStyle(LuxTheme.text)
            Text("Used \(Formatters.tb(data.storage.usedTb)) of \(Formatters.tb(data.storage.totalTb))  \(Formatters.percent(data.storage.usedPercent))")
                .foregroundStyle(LuxTheme.muted)
            Text("Active disks \(Int(data.storage.activeDisks ?? 0))  failed \(data.storage.failedDisks)  SMART errors \(data.storage.smartErrorCount)")
                .foregroundStyle(LuxTheme.text)
            Text("SMART").font(.system(size: 24, weight: .semibold)).foregroundStyle(LuxTheme.muted)
            ForEach(data.storage.smart) { disk in
                Text("\(disk.host) \(disk.device)  \(disk.health)  \(disk.tempC.map { String(format: "%.0f C", $0) } ?? "n/a")  errors \(disk.errors)")
                    .foregroundStyle(LuxTheme.text)
                    .font(.system(size: 22))
            }
            Text("Storage alerts").font(.system(size: 24, weight: .semibold)).foregroundStyle(LuxTheme.muted)
            if data.storage.alerts.isEmpty {
                Text("No storage alerts").foregroundStyle(LuxTheme.good)
            } else {
                ForEach(data.storage.alerts) { alert in
                    Text("\(alert.level): \(alert.message)").foregroundStyle(LuxTheme.warn)
                }
            }
        }
        .font(.system(size: 22))
    }
}

struct DockerDetailView: View {
    let data: DashboardPayload
    @State private var filter = "All"

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                ForEach(["All", "Healthy", "Attention"], id: \.self) { name in
                    Button(name) { filter = name }
                        .buttonStyle(PillButtonStyle())
                }
            }
            ScrollView {
                VStack(spacing: 8) {
                    ForEach(filtered) { item in
                        HStack {
                            Text(item.name).frame(width: 240, alignment: .leading)
                            Text(item.healthy ? "healthy" : item.state).frame(width: 140, alignment: .leading)
                            Text("CPU \(Formatters.percent(item.cpuPercent))").frame(width: 140, alignment: .leading)
                            Text("RAM \(Formatters.percent(item.memPercent))").frame(width: 140, alignment: .leading)
                            Text(Formatters.uptime(item.uptimeSeconds))
                            Spacer()
                        }
                        .font(.system(size: 22, weight: .medium))
                        .foregroundStyle(LuxTheme.text)
                    }
                }
            }
        }
    }

    private var filtered: [ContainerItem] {
        switch filter {
        case "Healthy": return data.containers.items.filter(\.healthy)
        case "Attention": return data.containers.items.filter { !$0.healthy }
        default: return data.containers.items
        }
    }
}

struct LanDetailView: View {
    let data: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Gluetun VPN \(data.vpn.state)  \(data.vpn.healthy ? "healthy" : "attention")")
                .font(.system(size: 24, weight: .semibold))
                .foregroundStyle(data.vpn.healthy ? LuxTheme.good : LuxTheme.warn)
            ForEach(data.lanClients) { client in
                HStack {
                    Text(client.hostname).frame(width: 280, alignment: .leading)
                    Text(client.ip).frame(width: 180, alignment: .leading)
                    Text(Formatters.bytes(client.bytes))
                    Spacer()
                }
                .font(.system(size: 22))
                .foregroundStyle(LuxTheme.text)
            }
        }
    }
}
