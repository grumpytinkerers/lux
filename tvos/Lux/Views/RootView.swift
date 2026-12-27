import SwiftUI

enum WallboardCard: String, Identifiable {
    case wan, dns, hosts, streams, media, storage, docker, lan
    var id: String { rawValue }
}

struct RootView: View {
    @StateObject private var settings: SettingsStore
    @StateObject private var store: WallboardStore
    @State private var selected: WallboardCard?
    @State private var showSettings = false

    init() {
        let settingsStore = SettingsStore()
        _settings = StateObject(wrappedValue: settingsStore)
        _store = StateObject(wrappedValue: WallboardStore(settings: settingsStore))
    }

    var body: some View {
        WallboardView(selected: $selected, showSettings: $showSettings)
            .environmentObject(settings)
            .environmentObject(store)
            .background(LuxTheme.background.ignoresSafeArea())
            .fullScreenCover(item: $selected) { card in
                DetailHostView(card: card)
                    .environmentObject(store)
                    .environmentObject(settings)
            }
            .fullScreenCover(isPresented: $showSettings) {
                SettingsView()
                    .environmentObject(settings)
                    .environmentObject(store)
            }
            .onAppear { store.start() }
            .onChange(of: settings.refreshInterval) { _, _ in
                store.restartTimer()
            }
            .onChange(of: settings.demoData) { _, _ in
                Task { await store.refresh() }
            }
    }
}
