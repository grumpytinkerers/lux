import SwiftUI

struct WallboardCardStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        CardChrome(configuration: configuration)
    }

    private struct CardChrome: View {
        let configuration: Configuration
        @Environment(\.isFocused) private var focused

        var body: some View {
            configuration.label
                .padding(16)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                .background(LuxTheme.card)
                .overlay(
                    RoundedRectangle(cornerRadius: 18)
                        .stroke(focused ? LuxTheme.accent : LuxTheme.border, lineWidth: focused ? 5 : 1)
                )
                .clipShape(RoundedRectangle(cornerRadius: 18))
                .scaleEffect(configuration.isPressed ? 0.985 : (focused ? 1.035 : 1.0))
                .shadow(color: Color.black.opacity(focused ? 0.55 : 0.25), radius: focused ? 22 : 6, y: focused ? 10 : 3)
                .animation(.easeOut(duration: 0.16), value: focused)
        }
    }
}

struct PillButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        PillChrome(configuration: configuration)
    }

    private struct PillChrome: View {
        let configuration: Configuration
        @Environment(\.isFocused) private var focused

        var body: some View {
            configuration.label
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
                .background(focused ? LuxTheme.cardAlt : LuxTheme.card)
                .overlay(
                    Capsule().stroke(focused ? LuxTheme.accent : LuxTheme.border, lineWidth: focused ? 3 : 1)
                )
                .clipShape(Capsule())
                .scaleEffect(focused ? 1.05 : 1.0)
        }
    }
}
