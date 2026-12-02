import Foundation

enum Direction: String, Codable, CaseIterable {
    case forward = "forward"
    case reverse = "reverse"
    case stop = "stop"
}

enum SteerInput: String, Codable, CaseIterable {
    case left = "left"
    case right = "right"
    case center = "center"
}

enum DriveInput: String, CaseIterable {
    case forward
    case reverse
    case left
    case right

    var displayName: String {
        switch self {
        case .forward: return "Forward"
        case .reverse: return "Reverse"
        case .left: return "Left"
        case .right: return "Right"
        }
    }

    var opposite: DriveInput {
        switch self {
        case .forward: return .reverse
        case .reverse: return .forward
        case .left: return .right
        case .right: return .left
        }
    }
}

enum ControlMode: String, Codable, CaseIterable {
    case app = "app"
    case gesture = "gesture"

    var title: String {
        switch self {
        case .app: return "Phone app"
        case .gesture: return "Hand gestures"
        }
    }

    var subtitle: String {
        switch self {
        case .app: return "Drive directly with on-screen buttons"
        case .gesture: return "Laptop camera tracks hand with MediaPipe"
        }
    }
}

enum LinkStatus: String {
    case disconnected = "Offline"
    case connecting = "Connecting…"
    case connected = "Online"
    case lost = "Signal lost"
}

enum LogLevel: String {
    case info
    case success
    case warn
    case error
}

struct LogEntry: Identifiable {
    let id: UUID = UUID()
    let timestamp: Date = Date()
    let level: LogLevel
    let message: String
}

struct RobotStatus: Codable {
    var mode: ControlMode?
    var direction: Direction?
    var speed: Double?
    var steering: Double?
    var batteryPercent: Double?
    var batteryVoltage: Double?
    var estop: Bool?
    var gesture: String?
    var uptimeMs: Double?
    var rssi: Double?
}

struct DriveCommand {
    var direction: Direction
    var speed: Int
    var steering: Int
}

struct Constants {
    static let maxSteerAngle: Double = 30.0
    static let driveInterval: TimeInterval = 0.150 // 150 ms
    static let statusInterval: TimeInterval = 1.0   // 1 s
    static let failuresBeforeLoss: Int = 2
    static let defaultHost: String = "192.168.4.1"
}
