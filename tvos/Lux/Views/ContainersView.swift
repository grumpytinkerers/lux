import SwiftUI

struct ContainersSectionView: View {
    @EnvironmentObject private var store: WallboardStore
    @State private var filter = "All"
    @State private var page = 0
    @FocusState private var focusedControl: String?

    private let pageSize = 8

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Containers")
                    .font(.system(size: 32, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                summaryPills
            }
            summaryHeader
            HStack(spacing: 12) {
                ForEach(["All", "Healthy", "Attention"], id: \.self) { name in
                    Button(name) {
                        filter = name
                        page = 0
                    }
                    .buttonStyle(PillButtonStyle())
                    .focused($focusedControl, equals: "filter-\(name)")
                }
                Spacer()
                if pageCount > 1 {
                    Button("Previous") { page = max(0, page - 1) }
                        .buttonStyle(PillButtonStyle())
                        .focused($focusedControl, equals: "page-prev")
                    Text("Page \(page + 1) / \(pageCount)")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(LuxTheme.muted)
                    Button("Next") { page = min(pageCount - 1, page + 1) }
                        .buttonStyle(PillButtonStyle())
                        .focused($focusedControl, equals: "page-next")
                }
            }
            GeometryReader { geo in
                let columns = 2
                let rows = 4
                let gap: CGFloat = 12
                let cardW = (geo.size.width - gap) / CGFloat(columns)
                let cardH = (geo.size.height - gap * CGFloat(rows - 1)) / CGFloat(rows)
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: gap) {
                    ForEach(pageItems) { item in
                        Button(action: {}) {
                            containerRow(item)
                        }
                        .buttonStyle(ContainerCardStyle())
                        .frame(width: cardW, height: cardH)
                    }
                }
            }
        }
        .onChange(of: filter) { _, _ in
            page = 0
        }
    }

    private var summaryPills: some View {
        HStack(spacing: 8) {
            StatusPill(text: "\(store.payload.containers.healthy) healthy", tint: LuxTheme.mint)
            StatusPill(text: "\(max(0, store.payload.containers.total - store.payload.containers.healthy)) attention", tint: LuxTheme.warn)
            StatusPill(text: "\(store.payload.containers.running) running", tint: LuxTheme.accent)
        }
    }

    private var summaryHeader: some View {
        let items = store.payload.containers.items
        let topCpu = items.max { ($0.cpuPct ?? $0.cpuPercent ?? 0) < ($1.cpuPct ?? $1.cpuPercent ?? 0) }
        let topMem = items.max { ($0.memPct ?? $0.memPercent ?? 0) < ($1.memPct ?? $1.memPercent ?? 0) }
        return HStack(spacing: 16) {
            DonutGauge(
                percent: store.payload.containers.total == 0 ? 0 : Double(store.payload.containers.healthy) / Double(store.payload.containers.total) * 100,
                tint: LuxTheme.mint,
                size: 72
            )
            MetricColumn(title: "Healthy", value: "\(store.payload.containers.healthy) / \(store.payload.containers.total)", color: LuxTheme.mint, valueSize: 20)
            MetricColumn(title: "Top CPU", value: topCpu.map { "\($0.name)  \(LuxFormat.percent($0.cpuPct ?? $0.cpuPercent, decimals: 1))" } ?? "n/a", color: LuxTheme.violet, valueSize: 18)
            MetricColumn(title: "Top RAM", value: topMem.map { "\($0.name)  \(LuxFormat.percent($0.memPct ?? $0.memPercent, decimals: 1))" } ?? "n/a", color: LuxTheme.accent, valueSize: 18)
            Spacer()
        }
        .padding(12)
        .background(LuxTheme.card)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(LuxTheme.border, lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }

    private func containerRow(_ item: ContainerItem) -> some View {
        HStack(spacing: 12) {
            RingGauge(percent: item.cpuPct ?? item.cpuPercent, label: "CPU", size: 64, line: 8, tint: LuxTheme.violet)
            VStack(alignment: .leading, spacing: 5) {
                HStack {
                    Text(item.name)
                        .font(.system(size: 18, weight: .semibold))
                        .foregroundStyle(LuxTheme.text)
                        .lineLimit(1)
                    Spacer()
                    StatusPill(text: item.healthy ? "Active" : item.health, tint: item.healthy ? LuxTheme.mint : LuxTheme.warn)
                }
                UsageBar(percent: item.memPct ?? item.memPercent, tint: LuxTheme.accent)
                Text("Mem \(LuxFormat.percent(item.memPct ?? item.memPercent, decimals: 1))  \(LuxFormat.uptime(item.uptimeSeconds))")
                    .font(.system(size: 12, weight: .medium))
                    .foregroundStyle(LuxTheme.muted)
                HStack(spacing: 12) {
                    Text("RX \(LuxFormat.bps(item.netRxBps))")
                    Text("TX \(LuxFormat.bps(item.netTxBps))")
                    Text("R \(LuxFormat.rate(item.blockReadBps))")
                    Text("W \(LuxFormat.rate(item.blockWriteBps))")
                }
                .font(.system(size: 12, weight: .semibold, design: .monospaced))
                .foregroundStyle(LuxTheme.mint)
            }
            Spacer(minLength: 0)
        }
    }

    private var filtered: [ContainerItem] {
        let items: [ContainerItem]
        switch filter {
        case "Healthy": items = store.payload.containers.items.filter(\.healthy)
        case "Attention": items = store.payload.containers.items.filter { !$0.healthy }
        default: items = store.payload.containers.items
        }
        return items.sorted { lhs, rhs in
            let left = attentionRank(lhs)
            let right = attentionRank(rhs)
            if left != right { return left < right }
            return (lhs.cpuPct ?? lhs.cpuPercent ?? 0) > (rhs.cpuPct ?? rhs.cpuPercent ?? 0)
        }
    }

    private var pageCount: Int {
        max(1, Int(ceil(Double(filtered.count) / Double(pageSize))))
    }

    private var pageItems: [ContainerItem] {
        let start = min(page, pageCount - 1) * pageSize
        return Array(filtered.dropFirst(start).prefix(pageSize))
    }

    private func attentionRank(_ item: ContainerItem) -> Int {
        if !item.healthy || item.state != "running" { return 0 }
        let cpu = item.cpuPct ?? item.cpuPercent ?? 0
        let mem = item.memPct ?? item.memPercent ?? 0
        if cpu >= 40 || mem >= 70 { return 1 }
        return 2
    }
}
