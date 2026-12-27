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
                .padding(18)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                .background(LuxTheme.card)
                .overlay(
                    RoundedRectangle(cornerRadius: 18)
                        .stroke(focused ? LuxTheme.accent : LuxTheme.border, lineWidth: focused ? 4 : 1)
                )
                .clipShape(RoundedRectangle(cornerRadius: 18))
                .scaleEffect(configuration.isPressed ? 0.985 : (focused ? 1.02 : 1.0))
                .shadow(color: Color.black.opacity(focused ? 0.55 : 0.25), radius: focused ? 18 : 6, y: focused ? 8 : 3)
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
                .background(focused ? LuxTheme.accent.opacity(0.22) : LuxTheme.card)
                .overlay(
                    Capsule().stroke(focused ? LuxTheme.accent : LuxTheme.border, lineWidth: focused ? 3 : 1)
                )
                .clipShape(Capsule())
                .scaleEffect(focused ? 1.04 : 1.0)
        }
    }
}

struct ContainerCardStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        ContainerChrome(configuration: configuration)
    }

    private struct ContainerChrome: View {
        let configuration: Configuration
        @Environment(\.isFocused) private var focused

        var body: some View {
            configuration.label
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(LuxTheme.card)
                .overlay(
                    RoundedRectangle(cornerRadius: 14)
                        .stroke(focused ? LuxTheme.accent : LuxTheme.border, lineWidth: focused ? 4 : 1)
                )
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .scaleEffect(configuration.isPressed ? 0.99 : (focused ? 1.015 : 1.0))
                .animation(.easeOut(duration: 0.14), value: focused)
        }
    }
}

struct TopBarTabStyle: ButtonStyle {
    let selected: Bool

    func makeBody(configuration: Configuration) -> some View {
        TopBarTabChrome(configuration: configuration, selected: selected)
    }

    private struct TopBarTabChrome: View {
        let configuration: Configuration
        let selected: Bool
        @Environment(\.isFocused) private var focused

        var body: some View {
            VStack(spacing: 6) {
                configuration.label
                    .foregroundStyle(selected || focused ? Color.white : LuxTheme.text)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)
                    .background(selected ? LuxTheme.accent : (focused ? LuxTheme.accent.opacity(0.28) : Color.clear))
                    .clipShape(Capsule())
                    .overlay(
                        Capsule()
                            .stroke(focused ? Color.white.opacity(0.85) : Color.clear, lineWidth: 2)
                    )
                Capsule()
                    .fill(selected ? LuxTheme.accent : Color.clear)
                    .frame(width: selected ? 28 : 0, height: 3)
            }
            .scaleEffect(focused ? 1.06 : 1.0)
            .animation(.easeOut(duration: 0.14), value: focused)
        }
    }
}
