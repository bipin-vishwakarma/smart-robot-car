import SwiftUI

extension Color {
    static let appBackground = Color(red: 0.984, green: 0.969, blue: 0.937) // #fbf7ef
    static let appForeground = Color(red: 0.231, green: 0.165, blue: 0.247) // #3b2a3f
    static let appCard = Color(red: 1.0, green: 0.992, blue: 0.976)        // #fffdf9
    static let appBorder = Color(red: 0.925, green: 0.886, blue: 0.824)      // #ece2d2
    static let appMuted = Color(red: 0.463, green: 0.388, blue: 0.478)       // #76637a

    // Pastel Tones
    static let appButter = Color(red: 0.992, green: 0.914, blue: 0.663)      // #fde9a9
    static let appButterDeep = Color(red: 0.890, green: 0.698, blue: 0.235)  // #e3b23c

    static let appPink = Color(red: 0.976, green: 0.812, blue: 0.851)        // #f9cfd9
    static let appPinkDeep = Color(red: 0.906, green: 0.478, blue: 0.592)    // #e77a97

    static let appLavender = Color(red: 0.867, green: 0.824, blue: 0.965)    // #ddd2f6
    static let appLavenderDeep = Color(red: 0.557, green: 0.451, blue: 0.820)// #8e73d1

    static let appMint = Color(red: 0.788, green: 0.925, blue: 0.839)        // #c9ecd6
    static let appMintDeep = Color(red: 0.310, green: 0.682, blue: 0.482)    // #4fae7b

    static let appSky = Color(red: 0.792, green: 0.898, blue: 0.973)         // #cae5f8
    static let appSkyDeep = Color(red: 0.298, green: 0.624, blue: 0.839)     // #4c9fd6

    static let appDestructive = Color(red: 0.831, green: 0.247, blue: 0.353) // #d43f5a
}

struct SoftCardModifier: ViewModifier {
    var backgroundColor: Color = .appCard
    var cornerRadius: CGFloat = 24

    func body(content: Content) -> some View {
        content
            .background(backgroundColor)
            .cornerRadius(cornerRadius)
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius)
                    .stroke(Color.appBorder, lineWidth: 1.5)
            )
            .shadow(color: Color.appForeground.opacity(0.06), radius: 8, x: 0, y: 4)
    }
}

extension View {
    func softCard(backgroundColor: Color = .appCard, cornerRadius: CGFloat = 24) -> some View {
        modifier(SoftCardModifier(backgroundColor: backgroundColor, cornerRadius: cornerRadius))
    }
}
