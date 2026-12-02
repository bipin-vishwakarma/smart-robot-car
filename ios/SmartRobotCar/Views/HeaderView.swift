import SwiftUI

struct HeaderView: View {
    @ObservedObject var viewModel: RobotViewModel

    var body: some View {
        HStack(spacing: 12) {
            // Car Icon
            ZStack {
                RoundedRectangle(cornerRadius: 16)
                    .fill(Color.appPink)
                    .frame(width: 44, height: 44)
                    .rotationEffect(.degrees(-6))

                Image(systemName: "car.fill")
                    .font(.system(size: 22, weight: .bold))
                    .foregroundColor(.appForeground)
            }

            VStack(alignment: .leading, spacing: 2) {
                Text("Smart Robot Car")
                    .font(.system(size: 19, weight: .bold, design: .rounded))
                    .foregroundColor(.appForeground)
                Text("ESP32 · Ackermann & 4WD")
                    .font(.system(size: 11, weight: .semibold, design: .rounded))
                    .foregroundColor(.appMuted)
            }

            Spacer()

            // Demo pill
            if viewModel.demoMode {
                HStack(spacing: 4) {
                    Image(systemName: "flask.fill")
                        .font(.system(size: 10))
                    Text("Demo")
                        .font(.system(size: 11, weight: .bold, design: .rounded))
                }
                .foregroundColor(.appForeground)
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(Color.appButter)
                .cornerRadius(20)
            }

            // Connection indicator
            HStack(spacing: 6) {
                Circle()
                    .fill(statusColor)
                    .frame(width: 9, height: 9)
                    .overlay(
                        Circle()
                            .stroke(statusColor.opacity(0.4), lineWidth: 3)
                            .scaleEffect(viewModel.link == .connected ? 1.4 : 1.0)
                    )

                Text(viewModel.link.rawValue)
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .foregroundColor(.appForeground)
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 6)
            .background(Color.appCard)
            .cornerRadius(20)
            .overlay(RoundedRectangle(cornerRadius: 20).stroke(Color.appBorder, lineWidth: 1))
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .background(Color.appBackground.opacity(0.95))
    }

    private var statusColor: Color {
        switch viewModel.link {
        case .connected: return .appMintDeep
        case .connecting: return .appButterDeep
        case .lost: return .appDestructive
        case .disconnected: return .appMuted.opacity(0.4)
        }
    }
}
