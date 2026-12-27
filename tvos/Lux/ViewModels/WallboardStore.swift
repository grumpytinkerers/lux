import Foundation
import Combine

@MainActor
final class WallboardStore: ObservableObject {
    @Published var payload: DashboardPayload = DemoData.dashboard()
    @Published var lastError: String?
    @Published var isLoading = false
    @Published var usingDemo = true
    @Published var lastUpdated = Date()

    private let client = DashboardClient()
    private var timer: Timer?
    private var settings: SettingsStore

    init(settings: SettingsStore) {
        self.settings = settings
    }

    func start() {
        Task { await refresh() }
        restartTimer()
    }

    func restartTimer() {
        timer?.invalidate()
        let interval = TimeInterval(max(5, settings.refreshInterval))
        timer = Timer.scheduledTimer(withTimeInterval: interval, repeats: true) { [weak self] _ in
            Task { @MainActor in
                await self?.refresh()
            }
        }
    }

    func refresh() async {
        usingDemo = settings.demoData
        if settings.demoData {
            payload = DemoData.dashboard()
            lastError = nil
            lastUpdated = Date()
            return
        }
        isLoading = true
        defer { isLoading = false }
        do {
            payload = try await client.fetch(serverURL: settings.serverURL, token: settings.apiToken)
            lastError = nil
            lastUpdated = Date()
        } catch {
            lastError = error.localizedDescription
        }
    }
}
