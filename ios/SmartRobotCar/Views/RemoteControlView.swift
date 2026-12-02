import SwiftUI

struct RemoteControlView: View {
    @ObservedObject var viewModel: RobotViewModel

    let speedPresets: [(label: String, val: Int, icon: String)] = [
        ("Tiny", 25, "tortoise.fill"),
        ("Cruise", 50, "bicycle"),
        ("Zippy", 75, "hare.fill"),
        ("Turbo", 100, "bolt.fill")
    ]

    var body: some View {
        VStack(spacing: 20) {
            // Steering & Car Visual
            SteeringIndicatorView(
                angle: viewModel.displaySteering,
                direction: viewModel.displayDirection,
                speed: viewModel.displaySpeed
            )

            // Blocked Reason / Status Pill
            HStack(spacing: 8) {
                if let reason = viewModel.blockedReason {
                    Image(systemName: "exclamationmark.triangle.fill")
                        .foregroundColor(.appButterDeep)
                    Text(reason)
                        .font(.system(size: 13, weight: .bold, design: .rounded))
                        .foregroundColor(.appForeground)
                } else if viewModel.isControlsLocked {
                    Image(systemName: "lock.fill")
                        .foregroundColor(.appMuted)
                    Text(lockMessage)
                        .font(.system(size: 13, weight: .semibold, design: .rounded))
                        .foregroundColor(.appMuted)
                } else {
                    Image(systemName: "sparkles")
                        .foregroundColor(.appMintDeep)
                    Text("Ready! Press & hold arrows to drive")
                        .font(.system(size: 13, weight: .semibold, design: .rounded))
                        .foregroundColor(.appForeground)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity)
            .background(viewModel.blockedReason != nil ? Color.appButter : Color.appCard)
            .cornerRadius(20)
            .overlay(RoundedRectangle(cornerRadius: 20).stroke(Color.appBorder, lineWidth: 1))

            // D-Pad Drive Buttons
            VStack(spacing: 12) {
                // Forward
                DriveButton(
                    input: .forward,
                    systemIcon: "arrow.up",
                    toneBg: Color.appMint,
                    active: viewModel.throttle == .forward,
                    locked: viewModel.isControlsLocked,
                    onPress: { viewModel.pressInput(.forward) },
                    onRelease: { viewModel.releaseInput(.forward) }
                )

                // Middle Row: Left, Speed Gauge, Right
                HStack(spacing: 12) {
                    DriveButton(
                        input: .left,
                        systemIcon: "arrow.left",
                        toneBg: Color.appSky,
                        active: viewModel.steerInput == .left,
                        locked: viewModel.isControlsLocked,
                        onPress: { viewModel.pressInput(.left) },
                        onRelease: { viewModel.releaseInput(.left) }
                    )

                    // Center Gauge
                    ZStack {
                        Circle()
                            .stroke(Color.appButter, style: StrokeStyle(lineWidth: 4, dash: [4, 4]))
                            .background(Circle().fill(Color.appCard))
                            .frame(width: 82, height: 82)

                        VStack(spacing: 2) {
                            Text("\(viewModel.displaySpeed)")
                                .font(.system(size: 26, weight: .bold, design: .rounded))
                                .foregroundColor(.appForeground)
                            Text("% speed")
                                .font(.system(size: 10, weight: .bold, design: .rounded))
                                .foregroundColor(.appMuted)
                        }
                    }

                    DriveButton(
                        input: .right,
                        systemIcon: "arrow.right",
                        toneBg: Color.appSky,
                        active: viewModel.steerInput == .right,
                        locked: viewModel.isControlsLocked,
                        onPress: { viewModel.pressInput(.right) },
                        onRelease: { viewModel.releaseInput(.right) }
                    )
                }

                // Reverse
                DriveButton(
                    input: .reverse,
                    systemIcon: "arrow.down",
                    toneBg: Color.appPink,
                    active: viewModel.throttle == .reverse,
                    locked: viewModel.isControlsLocked,
                    onPress: { viewModel.pressInput(.reverse) },
                    onRelease: { viewModel.releaseInput(.reverse) }
                )
            }

            // Speed Limit Slider & Presets
            VStack(spacing: 12) {
                HStack {
                    Text("Speed limit")
                        .font(.system(size: 13, weight: .bold, design: .rounded))
                        .foregroundColor(.appForeground)
                    Spacer()
                    Text("\(viewModel.speedLimit)%")
                        .font(.system(size: 14, weight: .bold, design: .rounded))
                        .foregroundColor(.appLavenderDeep)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(Color.white)
                        .cornerRadius(12)
                }

                Slider(
                    value: Binding(
                        get: { Double(viewModel.speedLimit) },
                        set: { viewModel.speedLimit = Int($0) }
                    ),
                    in: 10...100,
                    step: 5
                )
                .accentColor(.appLavenderDeep)
                .disabled(viewModel.mode == .gesture)

                HStack(spacing: 8) {
                    ForEach(speedPresets, id: \.val) { preset in
                        Button(action: {
                            HapticFeedback.shared.softTouch()
                            viewModel.speedLimit = preset.val
                        }) {
                            VStack(spacing: 4) {
                                Image(systemName: preset.icon)
                                    .font(.system(size: 14, weight: .bold))
                                Text(preset.label)
                                    .font(.system(size: 11, weight: .bold, design: .rounded))
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 8)
                            .background(viewModel.speedLimit == preset.val ? Color.white : Color.clear)
                            .foregroundColor(viewModel.speedLimit == preset.val ? .appLavenderDeep : .appForeground)
                            .cornerRadius(14)
                            .shadow(color: viewModel.speedLimit == preset.val ? Color.appForeground.opacity(0.06) : Color.clear, radius: 4, x: 0, y: 2)
                        }
                        .disabled(viewModel.mode == .gesture)
                    }
                }
            }
            .padding(14)
            .background(Color.appLavender.opacity(0.45))
            .cornerRadius(20)
        }
        .padding(16)
        .softCard()
    }

    private var lockMessage: String {
        if viewModel.link == .lost { return "Signal lost, motion stopped" }
        if viewModel.link != .connected { return "Connect to ESP32 to drive" }
        if viewModel.estop { return "Emergency stop is on" }
        if viewModel.mode == .gesture { return "Gesture mode: Laptop is in charge" }
        return "Controls locked"
    }
}

struct DriveButton: View {
    let input: DriveInput
    let systemIcon: String
    let toneBg: Color
    let active: Bool
    let locked: Bool
    let onPress: () -> Void
    let onRelease: () -> Void

    var body: some View {
        Button(action: {}) {
            VStack(spacing: 4) {
                Image(systemName: systemIcon)
                    .font(.system(size: 26, weight: .bold))
                Text(input.displayName)
                    .font(.system(size: 11, weight: .bold, design: .rounded))
            }
            .frame(width: 82, height: 82)
            .background(toneBg)
            .foregroundColor(.appForeground)
            .cornerRadius(24)
            .overlay(
                RoundedRectangle(cornerRadius: 24)
                    .stroke(Color.appBorder, lineWidth: 1.5)
            )
            .scaleEffect(active ? 0.94 : 1.0)
            .opacity(locked ? 0.45 : 1.0)
            .shadow(color: Color.appForeground.opacity(active ? 0.05 : 0.12), radius: active ? 2 : 5, x: 0, y: active ? 1 : 4)
        }
        .disabled(locked)
        ._onButtonGesture(
            pressing: { pressing in
                if pressing {
                    onPress()
                } else {
                    onRelease()
                }
            },
            perform: {}
        )
    }
}
