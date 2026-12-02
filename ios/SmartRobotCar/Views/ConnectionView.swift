import SwiftUI

struct ConnectionView: View {
    @ObservedObject var viewModel: RobotViewModel

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 10) {
                ZStack {
                    RoundedRectangle(cornerRadius: 12)
                        .fill(Color.appSky)
                        .frame(width: 36, height: 36)
                        .rotationEffect(.degrees(-6))
                    Image(systemName: "wifi")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundColor(.appForeground)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text("Wi-Fi link")
                        .font(.system(size: 16, weight: .bold, design: .rounded))
                        .foregroundColor(.appForeground)
                    Text("Talk to your ESP32 over HTTP")
                        .font(.system(size: 11, weight: .medium, design: .rounded))
                        .foregroundColor(.appMuted)
                }
                Spacer()
            }

            // IP Input
            VStack(alignment: .leading, spacing: 6) {
                Text("ESP32 IP address")
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .foregroundColor(.appForeground)

                HStack(spacing: 0) {
                    Text("http://")
                        .font(.system(size: 13, weight: .bold, design: .monospaced))
                        .foregroundColor(.appMuted)
                        .padding(.horizontal, 10)
                        .frame(maxHeight: .infinity)
                        .background(Color.appBorder.opacity(0.4))

                    TextField("192.168.4.1", text: $viewModel.host)
                        .keyboardType(.numbersAndPunctuation)
                        .autocapitalization(.none)
                        .disableAutocorrection(true)
                        .font(.system(size: 15, weight: .semibold, design: .monospaced))
                        .padding(.horizontal, 10)
                        .disabled(viewModel.link == .connected || viewModel.demoMode)
                }
                .frame(height: 44)
                .background(Color.appBackground)
                .cornerRadius(14)
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.appBorder, lineWidth: 1.5))

                Text(viewModel.demoMode ? "Locked while Demo Mode is on." : "Default ESP32 AP is 192.168.4.1")
                    .font(.system(size: 11, weight: .regular, design: .rounded))
                    .foregroundColor(.appMuted)
            }

            // Demo Mode Switch
            HStack {
                HStack(spacing: 10) {
                    Image(systemName: "flask.fill")
                        .foregroundColor(.appButterDeep)
                        .font(.system(size: 18))
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Demo Mode")
                            .font(.system(size: 13, weight: .bold, design: .rounded))
                            .foregroundColor(.appForeground)
                        Text("Simulated ESP32, no hardware needed")
                            .font(.system(size: 11, weight: .regular, design: .rounded))
                            .foregroundColor(.appMuted)
                    }
                }
                Spacer()
                Toggle("", isOn: Binding(
                    get: { viewModel.demoMode },
                    set: { viewModel.toggleDemoMode($0) }
                ))
                .labelsHidden()
                .accentColor(.appButterDeep)
            }
            .padding(12)
            .background(Color.appButter.opacity(0.55))
            .cornerRadius(16)

            // Connect Button
            Button(action: {
                if viewModel.link == .connected || viewModel.link == .lost {
                    viewModel.disconnect()
                } else {
                    viewModel.connect()
                }
            }) {
                HStack(spacing: 8) {
                    Image(systemName: viewModel.link == .connected ? "cable.connector.slash" : "cable.connector")
                        .font(.system(size: 16, weight: .bold))
                    Text(viewModel.link == .connecting ? "Connecting…" : (viewModel.link == .connected ? "Disconnect" : (viewModel.demoMode ? "Start Demo" : "Connect to ESP32")))
                        .font(.system(size: 15, weight: .bold, design: .rounded))
                }
                .foregroundColor(viewModel.link == .connected ? .appForeground : .white)
                .frame(maxWidth: .infinity)
                .frame(height: 48)
                .background(viewModel.link == .connected ? Color.appBorder.opacity(0.6) : Color.appForeground)
                .cornerRadius(24)
            }
            .disabled(viewModel.link == .connecting)
        }
        .padding(16)
        .softCard()
    }
}
