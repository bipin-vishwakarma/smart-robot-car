import SwiftUI

struct ModeSelectorView: View {
    @ObservedObject var viewModel: RobotViewModel

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                ZStack {
                    RoundedRectangle(cornerRadius: 12)
                        .fill(Color.appLavender)
                        .frame(width: 36, height: 36)
                        .rotationEffect(.degrees(-6))
                    Image(systemName: "switch.2")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundColor(.appForeground)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text("Control mode")
                        .font(.system(size: 16, weight: .bold, design: .rounded))
                        .foregroundColor(.appForeground)
                    Text("Who drives the car?")
                        .font(.system(size: 11, weight: .medium, design: .rounded))
                        .foregroundColor(.appMuted)
                }
                Spacer()
            }

            HStack(spacing: 10) {
                ModeCard(
                    title: "Phone App",
                    subtitle: "Drive with on-screen buttons",
                    systemIcon: "iphone",
                    toneBg: Color.appSky,
                    isSelected: viewModel.mode == .app,
                    onTap: { viewModel.changeMode(.app) }
                )

                ModeCard(
                    title: "Hand Gesture",
                    subtitle: "Laptop camera reads your hand",
                    systemIcon: "hand.raised.fill",
                    toneBg: Color.appLavender,
                    isSelected: viewModel.mode == .gesture,
                    onTap: { viewModel.changeMode(.gesture) }
                )
            }

            Text("Switching modes automatically stops the car first for safety.")
                .font(.system(size: 11, weight: .regular, design: .rounded))
                .foregroundColor(.appMuted)
        }
        .padding(16)
        .softCard()
    }
}

struct ModeCard: View {
    let title: String
    let subtitle: String
    let systemIcon: String
    let toneBg: Color
    let isSelected: Bool
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    ZStack {
                        RoundedRectangle(cornerRadius: 12)
                            .fill(isSelected ? Color.white : toneBg)
                            .frame(width: 36, height: 36)
                        Image(systemName: systemIcon)
                            .font(.system(size: 16, weight: .bold))
                            .foregroundColor(.appForeground)
                    }
                    Spacer()
                    if isSelected {
                        Image(systemName: "checkmark.circle.fill")
                            .font(.system(size: 18))
                            .foregroundColor(.appForeground)
                    }
                }

                Text(title)
                    .font(.system(size: 14, weight: .bold, design: .rounded))
                    .foregroundColor(.appForeground)

                Text(subtitle)
                    .font(.system(size: 10, weight: .medium, design: .rounded))
                    .foregroundColor(.appMuted)
                    .lineLimit(2)
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(isSelected ? toneBg : Color.appBackground)
            .cornerRadius(18)
            .overlay(
                RoundedRectangle(cornerRadius: 18)
                    .stroke(isSelected ? Color.appForeground : Color.appBorder, lineWidth: isSelected ? 2 : 1)
            )
        }
    }
}
