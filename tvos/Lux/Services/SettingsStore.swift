import Foundation
import Combine

@MainActor
final class SettingsStore: ObservableObject {
    @Published var serverURL: String
    @Published var apiToken: String
    @Published var refreshInterval: Int
    @Published var demoData: Bool

    private let defaults = UserDefaults.standard

    private enum Keys {
        static let serverURL = "lux.serverURL"
        static let apiToken = "lux.apiToken"
        static let refreshInterval = "lux.refreshInterval"
        static let demoData = "lux.demoData"
    }

    init() {
        let storedURL = defaults.string(forKey: Keys.serverURL)?.trimmingCharacters(in: .whitespacesAndNewlines)
        serverURL = (storedURL?.isEmpty == false) ? storedURL! : "https://lux.valhal.uk"
        apiToken = defaults.string(forKey: Keys.apiToken) ?? ""
        let interval = defaults.object(forKey: Keys.refreshInterval) as? Int ?? 30
        refreshInterval = max(5, interval)
        if defaults.object(forKey: Keys.demoData) == nil {
            demoData = true
        } else {
            demoData = defaults.bool(forKey: Keys.demoData)
        }
    }

    func save() {
        defaults.set(serverURL.trimmingCharacters(in: .whitespacesAndNewlines), forKey: Keys.serverURL)
        defaults.set(apiToken, forKey: Keys.apiToken)
        defaults.set(max(5, refreshInterval), forKey: Keys.refreshInterval)
        defaults.set(demoData, forKey: Keys.demoData)
    }
}
