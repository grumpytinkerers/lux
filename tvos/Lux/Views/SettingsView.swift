import SwiftUI

struct SettingsView: View {
    var embedded: Bool = false
    @EnvironmentObject private var settings: SettingsStore
    @EnvironmentObject private var store: WallboardStore
    @Environment(\.dismiss) private var dismiss
    @State private var intervalText = "30"

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Settings")
                .font(.system(size: 36, weight: .bold))
                .foregroundStyle(LuxTheme.text)
            HStack(alignment: .top, spacing: 16) {
                SectionCard(title: "Collector") {
                    VStack(alignment: .leading, spacing: 18) {
                        labeledField("Server URL", text: $settings.serverURL)
                        labeledField("API Token", text: $settings.apiToken)
                        labeledField("Logo Text", text: $settings.logoTextOverride)
                    }
                }
                SectionCard(title: "Display") {
                    VStack(alignment: .leading, spacing: 18) {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Refresh Interval (seconds)")
                                .foregroundStyle(LuxTheme.muted)
                            TextField("30", text: $intervalText)
                                .font(.system(size: 26))
                        }
                        Toggle("Demo Data", isOn: $settings.demoData)
                            .font(.system(size: 26, weight: .semibold))
                        HStack(spacing: 16) {
                            Button("Save") {
                                if let value = Int(intervalText) {
                                    settings.refreshInterval = max(5, value)
                                }
                                settings.save()
                                store.restartTimer()
                                Task { await store.refresh() }
                                if !embedded { dismiss() }
                            }
                            .buttonStyle(PillButtonStyle())
                            if !embedded {
                                Button("Cancel") { dismiss() }
                                    .buttonStyle(PillButtonStyle())
                            }
                        }
                        if let error = store.lastError, !store.usingDemo {
                            Text(error).foregroundStyle(LuxTheme.warn)
                        }
                    }
                }
            }
            Spacer()
        }
        .padding(embedded ? 0 : 60)
        .background(LuxTheme.background.ignoresSafeArea())
        .onAppear { intervalText = String(settings.refreshInterval) }
        .onExitCommand {
            if !embedded { dismiss() }
        }
    }

    private func labeledField(_ title: String, text: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).foregroundStyle(LuxTheme.muted)
            TextField(title, text: text)
                .font(.system(size: 26))
        }
    }
}
