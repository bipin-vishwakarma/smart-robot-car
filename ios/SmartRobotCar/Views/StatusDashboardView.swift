import SwiftUI

struct StatusDashboardView: View {
    @ObservedObject var viewModel: RobotViewModel

    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
            // ESP32 Status
            StatTileView(
                title: viewModel.demoMode ? "ESP32 (Demo)" : "ESP32 Wi-Fi",
                value: viewModel.link == .connected ? "Online" : (viewModel.link == .connecting ? "Wait…" : viewModel.link.rawValue),
                detail: viewModel.link == .connected ? "\(viewModel.latencyMs ?? 0) ms" : "Not connected",
                systemIcon: viewModel.link == .connected ? "wifi" : "wifi.slash",
                bgColor: Color.appSky,
                deepColor: Color.appSkyDeep,
                isAlert: viewModel.link == .lost
            )

            // Battery Status
            StatTileView(
                title: "Battery",
                value: batteryValueText,
                detail: batteryDetailText,
                systemIcon: batteryIconName,
                bgColor: Color.appMint,
                deepColor: Color.appMintDeep,
                isAlert: (viewModel.status?.batteryPercent ?? 100) < 20
            )

            // Control Mode
            StatTileView(
                title: "Mode",
                value: viewModel.mode == .app ? "Phone" : "Gesture",
                detail: viewModel.mode == .app ? "Touch & Keys" : "Laptop camera",
                systemIcon: viewModel.mode == .app ? "iphone" : "hand.raised.fill",
                bgColor: Color.appLavender,
                deepColor: Color.appLavenderDeep,
                isAlert: false
            )

            // Safety / E-Stop
            StatTileView(
                title: "Safety",
                value: viewModel.estop ? "E-Stop!" : (viewModel.link == .lost ? "Halted" : "All good"),
                detail: formatUptime(viewModel.status?.uptimeMs),
                systemIcon: viewModel.estop ? "exclamationmark.shield.fill" : "checkmark.shield.fill",
                bgColor: Color.appPink,
                deepColor: Color.appPinkDeep,
                isAlert: viewModel.estop
            )
        }
    }

    private var batteryValueText: String {
        if let pct = viewModel.status?.batteryPercent {
            return "\(Int(pct))%"
        }
        return viewModel.link == .connected ? "N/A" : "—"
    }

    private var batteryDetailText: String {
        if let v = viewModel.status?.batteryVoltage {
            return String(format: "%.2f V", v)
        }
        return viewModel.link == .connected ? "Not reported" : "Waiting…"
    }

    private var batteryIconName: String {
        guard let pct = viewModel.status?.batteryPercent else { return "battery.50" }
        if pct < 20 { return "battery.0" }
        if pct < 50 { return "battery.25" }
        if pct < 75 { return "battery.75" }
        return "battery.100"
    }

    private func formatUptime(_ ms: Double?) -> String {
        guard let ms = ms else { return "Uptime —" }
        let sec = Int(ms / 1000)
        let min = sec / 60
        return min > 0 ? "\(min)m \(sec % 60)s" : "\(sec)s"
    }
}

struct StatTileView: View {
    let title: String
    let value: String
    let detail: String
    let systemIcon: String
    let bgColor: Color
    let deepColor: Color
    var isAlert: Bool = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(title)
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .foregroundColor(isAlert ? .white.opacity(0.9) : .appForeground.opacity(0.8))
                Spacer()
                ZStack {
                    Circle()
                        .fill(isAlert ? Color.white.opacity(0.25) : Color.white.opacity(0.75))
                        .frame(width: 30, height: 30)
                    Image(systemName: systemIcon)
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(isAlert ? .white : deepColor)
                }
            }

            VStack(alignment: .leading, spacing: 2) {
                Text(value)
                    .font(.system(size: 22, weight: .bold, design: .rounded))
                    .foregroundColor(isAlert ? .white : .appForeground)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)

                Text(detail)
                    .font(.system(size: 11, weight: .semibold, design: .rounded))
                    .foregroundColor(isAlert ? .white.opacity(0.85) : .appMuted)
                    .lineLimit(1)
            }
        }
        .padding(14)
        .background(isAlert ? Color.appDestructive : bgColor)
        .cornerRadius(20)
        .shadow(color: Color.appForeground.opacity(0.04), radius: 4, x: 0, y: 2)
    }
}
