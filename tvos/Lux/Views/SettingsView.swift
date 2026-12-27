import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var settings: SettingsStore
    @EnvironmentObject private var store: WallboardStore
    @Environment(\.dismiss) private var dismiss
    @State private var intervalText = "30"

    var body: some View {
        ZStack {
            LuxTheme.background.ignoresSafeArea()
            VStack(alignment: .leading, spacing: 22) {
                Text("Settings")
                    .font(.system(size: 42, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                labeledField("Server URL", text: $settings.serverURL)
                labeledField("API Token", text: $settings.apiToken)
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
                        dismiss()
                    }
                    .buttonStyle(PillButtonStyle())
                    Button("Cancel") { dismiss() }
                        .buttonStyle(PillButtonStyle())
                }
                Text("Press Menu to return")
                    .foregroundStyle(LuxTheme.muted)
                Spacer()
            }
            .padding(60)
        }
        .onAppear { intervalText = String(settings.refreshInterval) }
        .onExitCommand { dismiss() }
    }

    private func labeledField(_ title: String, text: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).foregroundStyle(LuxTheme.muted)
            TextField(title, text: text)
                .font(.system(size: 26))
        }
    }
}
