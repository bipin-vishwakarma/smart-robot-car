import SwiftUI

struct SteeringIndicatorView: View {
    let angle: Double
    let direction: Direction
    let speed: Int

    var body: some View {
        VStack(spacing: 12) {
            ZStack {
                RoundedRectangle(cornerRadius: 24)
                    .fill(Color.appSky.opacity(0.5))
                    .frame(height: 180)

                // Visual Representation of Car & Wheels
                VStack(spacing: 20) {
                    // Front Axle & Steered Wheels
                    HStack(spacing: 60) {
                        WheelView(angle: angle)
                        WheelView(angle: angle)
                    }

                    // Car Chassis Body
                    ZStack {
                        RoundedRectangle(cornerRadius: 20)
                            .fill(Color.appPink)
                            .frame(width: 80, height: 70)
                            .overlay(
                                RoundedRectangle(cornerRadius: 20)
                                    .stroke(Color.appForeground, lineWidth: 2.5)
                            )

                        VStack(spacing: 4) {
                            // Windshield
                            RoundedRectangle(cornerRadius: 8)
                                .fill(Color.appLavender)
                                .frame(width: 50, height: 26)
                                .overlay(
                                    RoundedRectangle(cornerRadius: 8)
                                        .stroke(Color.appForeground, lineWidth: 2)
                                )

                            // Smiling headlights / grill
                            HStack(spacing: 18) {
                                Circle().fill(Color.appForeground).frame(width: 6, height: 6)
                                Circle().fill(Color.appForeground).frame(width: 6, height: 6)
                            }
                        }
                    }

                    // Rear Axle & Straight Wheels
                    HStack(spacing: 60) {
                        WheelView(angle: 0)
                        WheelView(angle: 0)
                    }
                }
            }

            // Angle & Drive Metrics
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Steering")
                        .font(.system(size: 11, weight: .bold, design: .rounded))
                        .foregroundColor(.appMuted)
                    Text(angle == 0 ? "Straight" : "\(angle < 0 ? "Left" : "Right") \(Int(abs(angle)))°")
                        .font(.system(size: 14, weight: .bold, design: .rounded))
                        .foregroundColor(.appForeground)
                }

                Spacer()

                // Slider indicator bar
                GeometryReader { geo in
                    ZStack(alignment: .leading) {
                        Capsule()
                            .fill(Color.appBorder)
                            .frame(height: 6)

                        let normalized = (angle + Constants.maxSteerAngle) / (Constants.maxSteerAngle * 2)
                        let knobPos = min(max(CGFloat(normalized) * geo.size.width - 8, 0), geo.size.width - 16)

                        Circle()
                            .fill(Color.appSkyDeep)
                            .frame(width: 16, height: 16)
                            .offset(x: knobPos)
                    }
                    .frame(height: geo.size.height)
                }
                .frame(width: 100, height: 20)

                Spacer()

                VStack(alignment: .trailing, spacing: 2) {
                    Text("Drive")
                        .font(.system(size: 11, weight: .bold, design: .rounded))
                        .foregroundColor(.appMuted)
                    Text(direction == .stop ? "Parked" : "\(direction == .forward ? "Fwd" : "Rev") \(speed)%")
                        .font(.system(size: 14, weight: .bold, design: .rounded))
                        .foregroundColor(direction == .stop ? .appForeground : .appMintDeep)
                }
            }
            .padding(.horizontal, 4)
        }
    }
}

struct WheelView: View {
    let angle: Double

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 4)
                .fill(Color.appMint)
                .frame(width: 14, height: 28)
                .overlay(
                    RoundedRectangle(cornerRadius: 4)
                        .stroke(Color.appForeground, lineWidth: 2)
                )

            RoundedRectangle(cornerRadius: 2)
                .fill(Color.appButter)
                .frame(width: 4, height: 12)
        }
        .rotationEffect(.degrees(angle))
        .animation(.linear(duration: 0.08), value: angle)
    }
}
