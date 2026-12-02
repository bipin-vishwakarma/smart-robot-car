import SwiftUI

struct ContentView: View {
    @StateObject private var viewModel = RobotViewModel()

    var body: some View {
        ZStack(alignment: .bottom) {
            Color.appBackground.ignoresSafeArea()

            VStack(spacing: 0) {
                // Top Sticky Header
                HeaderView(viewModel: viewModel)

                // Main Scrollable Content
                ScrollView {
                    VStack(spacing: 16) {
                        // Demo Mode notice banner
                        if viewModel.demoMode {
                            HStack(alignment: .top, spacing: 10) {
                                Image(systemName: "flask.fill")
                                    .font(.system(size: 14))
                                    .foregroundColor(.appButterDeep)
                                    .padding(.top, 2)

                                Text("**Demo Mode:** ESP32 hardware and battery telemetry are simulated. Disable Demo Mode in Wi-Fi link below to connect to real car.")
                                    .font(.system(size: 12, design: .rounded))
                                    .foregroundColor(.appForeground)
                                    .lineSpacing(2)
                            }
                            .padding(12)
                            .background(Color.appButter.opacity(0.45))
                            .cornerRadius(16)
                            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.appButterDeep.opacity(0.4), style: StrokeStyle(lineWidth: 1.5, dash: [4])))
                        }

                        // Status Dashboard Cards
                        StatusDashboardView(viewModel: viewModel)

                        // D-Pad Remote Controller with Steering View
                        RemoteControlView(viewModel: viewModel)

                        // Connection & Mode Settings
                        ConnectionView(viewModel: viewModel)
                        ModeSelectorView(viewModel: viewModel)

                        // Trip Diary / Logs
                        ActivityLogView(viewModel: viewModel)

                        // Footer note
                        Text("ESP32 Smart Robot Car · Drive gently")
                            .font(.system(size: 11, weight: .bold, design: .rounded))
                            .foregroundColor(.appMuted.opacity(0.7))
                            .padding(.top, 4)
                            .padding(.bottom, 80) // bottom padding for floating E-stop
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 12)
                }
            }

            // Bottom Floating Emergency Stop Bar
            VStack {
                Spacer()
                EmergencyStopView(viewModel: viewModel)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 12)
                    .background(
                        LinearGradient(
                            gradient: Gradient(colors: [Color.appBackground.opacity(0), Color.appBackground.opacity(0.95)]),
                            startPoint: .top,
                            endPoint: .bottom
                        )
                        .padding(.top, -20)
                    )
            }
            .ignoresSafeArea(.keyboard)
        }
    }
}
