import SwiftUI

struct WallboardView: View {
    @EnvironmentObject private var store: WallboardStore
    @Binding var selected: WallboardCard?
    @Binding var showSettings: Bool

    var body: some View {
        GeometryReader { geo in
            let pad = max(36, geo.size.width * 0.03)
            let gap: CGFloat = 14
            VStack(spacing: gap) {
                TopBarView(
                    wanIp: store.payload.wan.ip,
                    vpnIp: store.payload.vpn.ip,
                    alerts: store.payload.alerts,
                    demo: store.usingDemo,
                    onSettings: { showSettings = true }
                )
                .frame(height: 64)
                .overlay(alignment: .bottomLeading) {
                    if let error = store.lastError, !store.usingDemo {
                        Text(error)
                            .font(.system(size: 16, weight: .medium))
                            .foregroundStyle(LuxTheme.warn)
                            .offset(y: 18)
                    }
                }

                GeometryReader { grid in
                    let rowH = (grid.size.height - gap * 2) / 3
                    let col = (grid.size.width - gap * 3) / 4
                    VStack(spacing: gap) {
                        HStack(spacing: gap) {
                            card(.wan, width: col * 2 + gap, height: rowH) { WanCard(data: store.payload) }
                            card(.dns, width: col, height: rowH) { DnsCard(data: store.payload) }
                            card(.hosts, width: col, height: rowH) { HostsCard(data: store.payload) }
                        }
                        HStack(spacing: gap) {
                            card(.streams, width: col * 2 + gap, height: rowH) { StreamsCard(data: store.payload) }
                            card(.media, width: col, height: rowH) { MediaCard(data: store.payload) }
                            card(.storage, width: col, height: rowH) { StorageCard(data: store.payload) }
                        }
                        HStack(spacing: gap) {
                            card(.docker, width: col * 2 + gap, height: rowH) { DockerCard(data: store.payload) }
                            card(.lan, width: col * 2 + gap, height: rowH) { LanCard(data: store.payload) }
                        }
                    }
                }
            }
            .padding(pad)
        }
    }

    private func card<Content: View>(_ id: WallboardCard, width: CGFloat, height: CGFloat, @ViewBuilder content: () -> Content) -> some View {
        Button {
            selected = id
        } label: {
            content()
        }
        .buttonStyle(WallboardCardStyle())
        .frame(width: width, height: height)
    }
}
