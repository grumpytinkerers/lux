import SwiftUI

struct StatusOverviewView: View {
    @EnvironmentObject private var store: WallboardStore
    @Binding var selectedHost: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Text("Host Overview")
                    .font(.system(size: 32, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text(store.payload.alerts.message)
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(LuxTheme.alertColor(store.payload.alerts.level))
            }
            GeometryReader { geo in
                let gap: CGFloat = 16
                let width = (geo.size.width - gap) / 2
                let height = (geo.size.height - gap) / 2
                VStack(spacing: gap) {
                    HStack(spacing: gap) {
                        hostCard("odin", width: width, height: height)
                        hostCard("heimdall", width: width, height: height)
                    }
                    HStack(spacing: gap) {
                        hostCard("loki", width: width, height: height)
                        hostCard("valhal", width: width, height: height)
                    }
                }
            }
        }
    }

    private func hostCard(_ name: String, width: CGFloat, height: CGFloat) -> some View {
        let host = store.payload.hosts.first(where: { $0.host == name })
        return Button {
            selectedHost = name
        } label: {
            HostOverviewCard(name: name, host: host, payload: store.payload)
        }
        .buttonStyle(WallboardCardStyle())
        .frame(width: width, height: height)
    }
}

struct HostOverviewCard: View {
    let name: String
    let host: HostInfo?
    let payload: DashboardPayload

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(name)
                    .font(.system(size: 28, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text(Formatters.temp(host?.tempC))
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
            }
            HStack(spacing: 22) {
                if name == "valhal" {
                    RingGauge(percent: payload.storage.usedPercent, label: "RAID")
                    RingGauge(percent: host?.memPercent, label: "Mem")
                } else {
                    RingGauge(percent: host?.cpuPercent, label: "CPU")
                    RingGauge(percent: host?.memPercent, label: "Mem")
                }
                VStack(alignment: .leading, spacing: 10) {
                    MetricColumn(title: "upload", value: Formatters.bps(host?.network?.txBps ?? (name == "valhal" ? payload.wan.txBps : nil)), color: LuxTheme.upload)
                    MetricColumn(title: "download", value: Formatters.bps(host?.network?.rxBps ?? (name == "valhal" ? payload.wan.rxBps : nil)), color: LuxTheme.download)
                }
                VStack(alignment: .leading, spacing: 10) {
                    MetricColumn(title: "Read", value: Formatters.bps(host?.diskIo?.readBps), color: LuxTheme.good)
                    MetricColumn(title: "Write", value: Formatters.bps(host?.diskIo?.writeBps), color: LuxTheme.good)
                }
                Spacer(minLength: 0)
            }
            Spacer(minLength: 0)
            HStack(spacing: 14) {
                strip("RAID5 md0", "\(payload.storage.raidState)  \(Formatters.percent(payload.storage.usedPercent))")
                strip("SMART", payload.storage.smartErrorCount == 0 ? "ok" : "\(payload.storage.smartErrorCount) errors")
                strip("xyOps", payload.xyops.activeCount == 0 ? "clear" : "\(payload.xyops.activeCount) alerts")
                if name == "valhal" {
                    strip("Uptime", Formatters.uptime(payload.uptime.seconds ?? host?.uptimeSeconds))
                } else {
                    strip("Uptime", Formatters.uptime(host?.uptimeSeconds))
                }
            }
        }
    }

    private func strip(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.system(size: 12, weight: .semibold)).foregroundStyle(LuxTheme.muted)
            Text(value).font(.system(size: 14, weight: .semibold)).foregroundStyle(LuxTheme.text).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
