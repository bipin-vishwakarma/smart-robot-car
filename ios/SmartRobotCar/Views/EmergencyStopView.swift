import SwiftUI

struct EmergencyStopView: View {
    @ObservedObject var viewModel: RobotViewModel

    var body: some View {
        HStack(spacing: 12) {
            Button(action: {
                viewModel.triggerEmergencyStop()
            }) {
                HStack(spacing: 10) {
                    Image(systemName: "hand.raised.fill")
                        .font(.system(size: 20, weight: .bold))
                    Text(viewModel.estop ? "EMERGENCY STOPPED" : "EMERGENCY STOP")
                        .font(.system(size: 16, weight: .bold, design: .rounded))
                }
                .foregroundColor(.white)
                .frame(maxWidth: .infinity)
                .frame(height: 54)
                .background(Color.appDestructive)
                .cornerRadius(28)
                .shadow(color: Color.appDestructive.opacity(0.4), radius: viewModel.estop ? 10 : 4, x: 0, y: 3)
                .scaleEffect(viewModel.estop ? 0.98 : 1.0)
            }

            if viewModel.estop {
                Button(action: {
                    viewModel.resetEmergencyStop()
                }) {
                    HStack(spacing: 6) {
                        Image(systemName: "arrow.counterclockwise")
                            .font(.system(size: 14, weight: .bold))
                        Text("Reset")
                            .font(.system(size: 14, weight: .bold, design: .rounded))
                    }
                    .foregroundColor(.appForeground)
                    .frame(height: 54)
                    .padding(.horizontal, 20)
                    .background(Color.appMint)
                    .cornerRadius(28)
                    .shadow(color: Color.appForeground.opacity(0.1), radius: 4, x: 0, y: 2)
                }
                .transition(.scale.combined(with: .opacity))
            }
        }
        .animation(.spring(response: 0.3, dampingFraction: 0.7), value: viewModel.estop)
    }
}
