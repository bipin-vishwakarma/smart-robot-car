import SwiftUI

struct ActivityLogView: View {
    @ObservedObject var viewModel: RobotViewModel
    private let timeFormat: DateFormatter = {
        let f = DateFormatter()
        f.dateFormat = "HH:mm:ss"
        return f
    }()

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 10) {
                ZStack {
                    RoundedRectangle(cornerRadius: 12)
                        .fill(Color.appButter)
                        .frame(width: 36, height: 36)
                        .rotationEffect(.degrees(-6))
                    Image(systemName: "list.bullet.rectangle.portrait")
                        .font(.system(size: 16, weight: .bold))
                        .foregroundColor(.appForeground)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text("Trip diary")
                        .font(.system(size: 16, weight: .bold, design: .rounded))
                        .foregroundColor(.appForeground)
                    Text("Live telemetry and event log")
                        .font(.system(size: 11, weight: .medium, design: .rounded))
                        .foregroundColor(.appMuted)
                }
                Spacer()
            }

            if viewModel.logs.isEmpty {
                Text("Nothing yet. Connect to begin!")
                    .font(.system(size: 12, weight: .medium, design: .rounded))
                    .foregroundColor(.appMuted)
                    .padding(.vertical, 8)
            } else {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 8) {
                        ForEach(viewModel.logs) { log in
                            HStack(alignment: .top, spacing: 8) {
                                Circle()
                                    .fill(levelColor(log.level))
                                    .frame(width: 6, height: 6)
                                    .padding(.top, 5)

                                Text(log.message)
                                    .font(.system(size: 12, weight: log.level == .error ? .bold : .regular, design: .rounded))
                                    .foregroundColor(log.level == .error ? .appDestructive : .appForeground)
                                    .frame(maxWidth: .infinity, alignment: .leading)

                                Text(timeFormat.string(from: log.timestamp))
                                    .font(.system(size: 10, weight: .semibold, design: .monospaced))
                                    .foregroundColor(.appMuted)
                            }
                        }
                    }
                    .padding(.vertical, 4)
                }
                .frame(maxHeight: 140)
            }
        }
        .padding(16)
        .softCard()
    }

    private func levelColor(_ level: LogLevel) -> Color {
        switch level {
        case .info: return .appSkyDeep
        case .success: return .appMintDeep
        case .warn: return .appButterDeep
        case .error: return .appDestructive
        }
    }
}
