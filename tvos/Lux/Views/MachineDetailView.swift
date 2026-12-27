import SwiftUI

struct MachineDetailView: View {
    let hostName: String
    let onBack: () -> Void
    @EnvironmentObject private var store: WallboardStore

    var host: HostInfo? {
        store.payload.hosts.first(where: { $0.host == hostName })
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text(hostName)
                    .font(.system(size: 32, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text("Press Menu to return")
                    .foregroundStyle(LuxTheme.muted)
                Button("Overview", action: onBack)
                    .buttonStyle(PillButtonStyle())
            }
            HStack(alignment: .top, spacing: 16) {
                cpuPanel
                    .frame(maxWidth: .infinity)
                memoryPanel
                    .frame(width: 360)
                networkPanel
                    .frame(width: 380)
            }
            .frame(maxHeight: hostName == "odin" ? 380 : CGFloat.infinity)
            if hostName == "odin" {
                containerPanel
            }
        }
        .onExitCommand(perform: onBack)
    }

    private var cpuPanel: some View {
        SectionCard(title: "CPU") {
            HStack(alignment: .top, spacing: 20) {
                VStack(alignment: .leading, spacing: 8) {
                    Text(Formatters.percent(host?.cpuPercent))
                        .font(.system(size: 52, weight: .heavy, design: .rounded))
                        .foregroundStyle(LuxTheme.text)
                    cpuFlag("SYS", host?.cpu?.sysPct, LuxTheme.sys)
                    cpuFlag("USER", host?.cpu?.userPct, LuxTheme.user)
                    cpuFlag("IOWAIT", host?.cpu?.iowaitPct, LuxTheme.iowait)
                    cpuFlag("STEAL", host?.cpu?.stealPct, LuxTheme.steal)
                    HStack(spacing: 18) {
                        labeled("CORES", host?.coreCount.map { String(Int($0)) } ?? "n/a")
                        labeled("IDLE", Formatters.percent(host?.cpu?.idlePct))
                        labeled("UPTIME", Formatters.uptime(host?.uptimeSeconds))
                    }
                }
                CoreDotMatrix(cores: host?.cpu?.cores ?? [])
                Spacer(minLength: 0)
                LoadRings(load1: host?.load1, load5: host?.load5, load15: host?.load15, cores: host?.coreCount)
            }
        }
    }

    private var memoryPanel: some View {
        SectionCard(title: "Memory") {
            HStack {
                VStack(alignment: .leading, spacing: 12) {
                    labeled("FREE", Formatters.bytes(host?.mem?.freeBytes))
                    labeled("USED", Formatters.bytes(host?.mem?.usedBytes))
                    labeled("PAGE CACHE", Formatters.bytes(host?.mem?.cachedBytes))
                }
                Spacer()
                DonutGauge(percent: host?.memPercent, tint: LuxTheme.good, size: 132)
            }
        }
    }

    private var networkPanel: some View {
        SectionCard(title: "Network") {
            HStack {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Image(systemName: "arrow.down")
                        Text(Formatters.bps(host?.network?.rxBps))
                    }
                    .foregroundStyle(LuxTheme.download)
                    HStack {
                        Image(systemName: "arrow.up")
                        Text(Formatters.bps(host?.network?.txBps))
                    }
                    .foregroundStyle(LuxTheme.upload)
                    labeled("RX TOTAL", Formatters.bytes(host?.network?.rxTotalBytes))
                    labeled("TX TOTAL", Formatters.bytes(host?.network?.txTotalBytes))
                    labeled("RETRANS", Formatters.percent1(host?.network?.retransPct))
                    labeled("ACTIVE", host?.network?.tcpActive.map { String(Int($0)) } ?? "n/a")
                    labeled("PASSIVE", host?.network?.tcpPassive.map { String(Int($0)) } ?? "n/a")
                    labeled("FAILS", host?.network?.tcpFails.map { String(Int($0)) } ?? "n/a")
                }
                .font(.system(size: 16, weight: .semibold))
                Spacer()
                DonutGauge(percent: networkDownShare, tint: LuxTheme.upload, size: 120)
            }
        }
    }

    private var containerPanel: some View {
        SectionCard(title: "Containers") {
            VStack(spacing: 8) {
                ForEach(store.payload.containers.items.prefix(8)) { item in
                    HStack(spacing: 14) {
                        RingGauge(percent: item.cpuPct ?? item.cpuPercent, label: "CPU", size: 52, line: 6)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.name)
                                .font(.system(size: 18, weight: .semibold))
                                .foregroundStyle(LuxTheme.text)
                            Text("\(Formatters.uptime(item.uptimeSeconds))  (\(item.health))")
                                .font(.system(size: 13))
                                .foregroundStyle(item.healthy ? LuxTheme.good : LuxTheme.warn)
                        }
                        .frame(width: 240, alignment: .leading)
                        compact("CPU", Formatters.percent(item.cpuPct ?? item.cpuPercent))
                        compact("Mem", Formatters.bytes(item.memUsedBytes ?? item.memBytes))
                        compact("Net", "\(Formatters.bytes(item.netRxBytes)) / \(Formatters.bytes(item.netTxBytes))")
                        compact("Disk", "\(Formatters.bytes(item.blockReadBytes)) / \(Formatters.bytes(item.blockWriteBytes))")
                        Spacer()
                    }
                }
            }
        }
    }

    private var networkDownShare: Double {
        let total = (host?.network?.rxBps ?? 0) + (host?.network?.txBps ?? 0)
        guard total > 0 else { return 0 }
        return ((host?.network?.rxBps ?? 0) / total) * 100
    }

    private func cpuFlag(_ title: String, _ value: Double?, _ color: Color) -> some View {
        HStack(spacing: 8) {
            Circle().fill(color).frame(width: 10, height: 10)
            Text(title).foregroundStyle(LuxTheme.muted)
            Text(Formatters.percent1(value)).foregroundStyle(LuxTheme.text)
        }
        .font(.system(size: 15, weight: .semibold))
    }

    private func labeled(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.system(size: 12, weight: .semibold)).foregroundStyle(LuxTheme.muted)
            Text(value).font(.system(size: 16, weight: .semibold)).foregroundStyle(LuxTheme.text)
        }
    }

    private func compact(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.system(size: 12, weight: .semibold)).foregroundStyle(LuxTheme.muted)
            Text(value).font(.system(size: 15, weight: .semibold)).foregroundStyle(LuxTheme.good).lineLimit(1)
        }
        .frame(minWidth: 160, alignment: .leading)
    }
}
