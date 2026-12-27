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
                    RoundedRectangle(cornerRadius: 16)
                        .stroke(focused ? LuxTheme.accent : LuxTheme.border, lineWidth: focused ? 2 : 1)
                )
                .clipShape(RoundedRectangle(cornerRadius: 16))
                .shadow(color: focused ? LuxTheme.focusGlow : Color.black.opacity(0.28), radius: focused ? 16 : 6, y: focused ? 0 : 3)
                .scaleEffect(configuration.isPressed ? 0.985 : (focused ? 1.015 : 1.0))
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
                .background(focused ? LuxTheme.accent.opacity(0.18) : LuxTheme.cardRaised)
                .overlay(
                    Capsule().stroke(focused ? LuxTheme.accent : LuxTheme.border, lineWidth: focused ? 2 : 1)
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
                    RoundedRectangle(cornerRadius: 16)
                        .stroke(focused ? LuxTheme.accent : LuxTheme.border, lineWidth: focused ? 2 : 1)
                )
                .clipShape(RoundedRectangle(cornerRadius: 16))
                .shadow(color: focused ? LuxTheme.focusGlow : Color.clear, radius: focused ? 12 : 0)
                .scaleEffect(configuration.isPressed ? 0.99 : (focused ? 1.012 : 1.0))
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
                    .background(selected ? LuxTheme.magenta : (focused ? LuxTheme.accent.opacity(0.22) : Color.clear))
                    .clipShape(Capsule())
                    .overlay(
                        Capsule()
                            .stroke(focused ? LuxTheme.accent : Color.clear, lineWidth: 2)
                    )
                Capsule()
                    .fill(selected ? LuxTheme.magenta : Color.clear)
                    .frame(width: selected ? 28 : 0, height: 3)
            }
            .scaleEffect(focused ? 1.04 : 1.0)
            .animation(.easeOut(duration: 0.14), value: focused)
        }
    }
}
