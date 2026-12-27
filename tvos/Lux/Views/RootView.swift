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
        HStack(spacing: 0) {
            SidebarView(section: $section)
                .frame(width: 240)
            ZStack {
                LuxTheme.background
                content
                    .padding(28)
            }
        }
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
        .onExitCommand {
            if selectedHost != nil {
                selectedHost = nil
            }
        }
    }

    @ViewBuilder
    private var content: some View {
        if let selectedHost, section == .status {
            MachineDetailView(hostName: selectedHost, onBack: { self.selectedHost = nil })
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

struct SidebarView: View {
    @Binding var section: LuxSection
    @EnvironmentObject private var store: WallboardStore

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("LUX")
                .font(.system(size: 34, weight: .heavy, design: .rounded))
                .foregroundStyle(LuxTheme.accent)
                .padding(.horizontal, 16)
                .padding(.top, 28)
            if store.usingDemo {
                Text("DEMO")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(LuxTheme.background)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(LuxTheme.accent)
                    .clipShape(Capsule())
                    .padding(.horizontal, 16)
            }
            ForEach([LuxSection.status, .network, .media, .containers]) { item in
                sidebarButton(item)
            }
            Spacer()
            sidebarButton(.settings)
                .padding(.bottom, 24)
        }
        .padding(.horizontal, 12)
        .background(LuxTheme.card.ignoresSafeArea())
    }

    private func sidebarButton(_ item: LuxSection) -> some View {
        Button {
            section = item
        } label: {
            HStack(spacing: 12) {
                Image(systemName: item.symbol)
                    .font(.system(size: 20, weight: .semibold))
                Text(item.title)
                    .font(.system(size: 22, weight: .semibold))
                Spacer()
            }
            .foregroundStyle(section == item ? Color.white : LuxTheme.text)
        }
        .buttonStyle(SidebarItemStyle(selected: section == item))
    }
}
