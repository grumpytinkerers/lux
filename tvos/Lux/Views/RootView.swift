import SwiftUI

enum LuxSection: String, CaseIterable, Identifiable {
    case status, network, media, containers, settings
    var id: String { rawValue }

    var title: String {
        switch self {
        case .status: return "Status"
        case .network: return "Network"
        case .media: return "Media"
        case .containers: return "Containers"
        case .settings: return "Settings"
        }
    }

    var symbol: String {
        switch self {
        case .status: return "square.grid.2x2"
        case .network: return "network"
        case .media: return "play.rectangle"
        case .containers: return "shippingbox"
        case .settings: return "gearshape"
        }
    }
}

struct RootView: View {
    @StateObject private var settings: SettingsStore
    @StateObject private var store: WallboardStore
    @State private var section: LuxSection = .status
    @State private var selectedHost: String?

    init() {
        let settingsStore = SettingsStore()
        _settings = StateObject(wrappedValue: settingsStore)
        _store = StateObject(wrappedValue: WallboardStore(settings: settingsStore))
    }

    var body: some View {
        VStack(spacing: 16) {
            TopBarView(section: $section, selectedHost: $selectedHost)
            ZStack {
                LuxTheme.background
                content
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .focusSection()
        }
        .padding(.horizontal, 24)
        .padding(.top, 12)
        .padding(.bottom, 16)
        .background(LuxTheme.background.ignoresSafeArea())
        .environmentObject(settings)
        .environmentObject(store)
        .onAppear { store.start() }
        .onChange(of: settings.refreshInterval) { _, _ in
            store.restartTimer()
        }
        .onChange(of: settings.demoData) { _, _ in
            Task { await store.refresh() }
        }
        .onChange(of: section) { _, newSection in
            if newSection != .status {
                selectedHost = nil
            }
        }
        .onExitCommand {
            if selectedHost != nil {
                selectedHost = nil
                section = .status
            }
        }
    }

    @ViewBuilder
    private var content: some View {
        if let selectedHost, section == .status {
            MachineDetailView(hostName: selectedHost, onBack: {
                self.selectedHost = nil
                self.section = .status
            })
        } else {
            switch section {
            case .status:
                StatusOverviewView(selectedHost: $selectedHost)
            case .network:
                NetworkSectionView()
            case .media:
                MediaSectionView()
            case .containers:
                ContainersSectionView()
            case .settings:
                SettingsView(embedded: true)
            }
        }
    }
}

struct TopBarView: View {
    @Binding var section: LuxSection
    @Binding var selectedHost: String?
    @EnvironmentObject private var store: WallboardStore
    @EnvironmentObject private var settings: SettingsStore
    @FocusState private var focusedTab: LuxSection?

    var body: some View {
        HStack(spacing: 20) {
            Text(settings.resolvedLogoText(dashboardValue: store.payload.logoText))
                .font(.system(size: 30, weight: .heavy, design: .rounded))
                .foregroundStyle(LuxTheme.accent)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
                .frame(minWidth: 88, maxWidth: 240, alignment: .leading)

            Spacer(minLength: 8)

            HStack(spacing: 8) {
                ForEach(LuxSection.allCases) { item in
                    tabButton(item)
                }
            }
            .focusSection()

            Spacer(minLength: 8)

            statusCluster
                .frame(width: 280, alignment: .trailing)
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity)
        .background(LuxTheme.cardRaised)
        .overlay(
            RoundedRectangle(cornerRadius: 16)
                .stroke(LuxTheme.hairline, lineWidth: 1)
        )
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .focusSection()
    }

    private func tabButton(_ item: LuxSection) -> some View {
        Button {
            if item == .status {
                selectedHost = nil
            }
            section = item
        } label: {
            HStack(spacing: 8) {
                Image(systemName: item.symbol)
                    .font(.system(size: 16, weight: .semibold))
                Text(item.title)
                    .font(.system(size: 20, weight: .semibold))
            }
        }
        .buttonStyle(TopBarTabStyle(selected: section == item))
        .focused($focusedTab, equals: item)
    }

    private var statusCluster: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            HStack(spacing: 12) {
                HStack(spacing: 6) {
                    Circle()
                        .fill(store.usingDemo ? LuxTheme.magenta : LuxTheme.mint)
                        .frame(width: 8, height: 8)
                    Text(store.usingDemo ? "Demo" : "Live")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(store.usingDemo ? LuxTheme.canvas : LuxTheme.canvas)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(store.usingDemo ? LuxTheme.magenta : LuxTheme.mint)
                .clipShape(Capsule())

                VStack(alignment: .trailing, spacing: 1) {
                    Text("Updated \(LuxFormat.clock(store.lastUpdated))")
                        .font(.system(size: 13, weight: .semibold, design: .monospaced))
                        .foregroundStyle(LuxTheme.muted)
                    Text(LuxFormat.clock(context.date))
                        .font(.system(size: 20, weight: .bold, design: .monospaced))
                        .foregroundStyle(LuxTheme.text)
                }
            }
        }
    }
}
