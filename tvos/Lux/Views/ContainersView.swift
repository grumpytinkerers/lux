import SwiftUI

struct ContainersSectionView: View {
    @EnvironmentObject private var store: WallboardStore
    @State private var filter = "All"

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text("Containers")
                    .font(.system(size: 32, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text("\(store.payload.containers.healthy) healthy / \(store.payload.containers.total)")
                    .foregroundStyle(LuxTheme.mint)
            }
            HStack(spacing: 12) {
                ForEach(["All", "Healthy", "Attention"], id: \.self) { name in
                    Button(name) { filter = name }
                        .buttonStyle(PillButtonStyle())
                }
            }
            ScrollView {
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 14) {
                    ForEach(filtered) { item in
                        Button(action: {}) {
                            containerRow(item)
                        }
                        .buttonStyle(ContainerCardStyle())
                    }
                }
            }
        }
    }

    private func containerRow(_ item: ContainerItem) -> some View {
        HStack(spacing: 14) {
            RingGauge(percent: item.cpuPct ?? item.cpuPercent, label: "CPU", size: 72, line: 8, tint: LuxTheme.violet)
            VStack(alignment: .leading, spacing: 5) {
                HStack {
                    Text(item.name)
                        .font(.system(size: 22, weight: .semibold))
                        .foregroundStyle(LuxTheme.text)
                    Spacer()
                    StatusPill(text: item.healthy ? "Active" : item.health, tint: item.healthy ? LuxTheme.mint : LuxTheme.warn)
                }
                Text(LuxFormat.uptime(item.uptimeSeconds))
                    .font(.system(size: 14))
                    .foregroundStyle(LuxTheme.muted)
                HStack(spacing: 16) {
                    Text("Mem \(LuxFormat.percent(item.memPct ?? item.memPercent))")
                    Text("RX \(LuxFormat.bytes(item.netRxBytes))")
                    Text("TX \(LuxFormat.bytes(item.netTxBytes))")
                }
                .font(.system(size: 14, weight: .medium))
                .foregroundStyle(LuxTheme.muted)
                HStack(spacing: 16) {
                    Text("Read \(LuxFormat.bytes(item.blockReadBytes))")
                    Text("Write \(LuxFormat.bytes(item.blockWriteBytes))")
                }
                .font(.system(size: 14, weight: .medium))
                .foregroundStyle(LuxTheme.mint)
            }
            Spacer()
        }
    }

    private var filtered: [ContainerItem] {
        switch filter {
        case "Healthy": return store.payload.containers.items.filter(\.healthy)
        case "Attention": return store.payload.containers.items.filter { !$0.healthy }
        default: return store.payload.containers.items
        }
    }
}
