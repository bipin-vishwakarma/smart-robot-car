import Foundation

protocol RobotClient {
    func getStatus() async throws -> RobotStatus
    func drive(_ command: DriveCommand) async throws
    func emergencyStop() async throws
    func resetEmergencyStop() async throws
    func setMode(_ mode: ControlMode) async throws
}

final class ESP32Client: RobotClient {
    private let host: String
    private let session: URLSession

    init(host: String) {
        self.host = host
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "http://", with: "", options: .caseInsensitive)
            .replacingOccurrences(of: "https://", with: "", options: .caseInsensitive)
            .trimmingCharacters(in: CharacterSet(charactersIn: "/"))

        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 1.2
        config.timeoutIntervalForResource = 2.0
        config.waitsForConnectivity = false
        self.session = URLSession(configuration: config)
    }

    private func makeURL(path: String, queryItems: [URLQueryItem]? = nil) throws -> URL {
        var components = URLComponents()
        components.scheme = "http"
        components.host = host.components(separatedBy: ":").first
        if let portString = host.components(separatedBy: ":").dropFirst().first, let port = Int(portString) {
            components.port = port
        }
        components.path = path.hasPrefix("/") ? path : "/\(path)"
        components.queryItems = queryItems
        guard let url = components.url else {
            throw URLError(.badURL)
        }
        return url
    }

    func getStatus() async throws -> RobotStatus {
        let url = try makeURL(path: "/status")
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.cachePolicy = .reloadIgnoringLocalCacheData

        let (data, response) = try await session.data(for: request)
        guard let httpResponse = response as? HTTPURLResponse, (200...299).contains(httpResponse.statusCode) else {
            throw URLError(.badServerResponse)
        }
        let decoder = JSONDecoder()
        return try decoder.decode(RobotStatus.self, from: data)
    }

    func drive(_ command: DriveCommand) async throws {
        let queryItems = [
            URLQueryItem(name: "dir", value: command.direction.rawValue),
            URLQueryItem(name: "speed", value: String(command.speed)),
            URLQueryItem(name: "steer", value: String(command.steering))
        ]
        let url = try makeURL(path: "/drive", queryItems: queryItems)
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.cachePolicy = .reloadIgnoringLocalCacheData

        let (_, response) = try await session.data(for: request)
        guard let httpResponse = response as? HTTPURLResponse, (200...299).contains(httpResponse.statusCode) else {
            throw URLError(.badServerResponse)
        }
    }

    func emergencyStop() async throws {
        let url = try makeURL(path: "/stop")
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.cachePolicy = .reloadIgnoringLocalCacheData
        _ = try await session.data(for: request)
    }

    func resetEmergencyStop() async throws {
        let url = try makeURL(path: "/reset")
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.cachePolicy = .reloadIgnoringLocalCacheData
        _ = try await session.data(for: request)
    }

    func setMode(_ mode: ControlMode) async throws {
        let queryItems = [URLQueryItem(name: "value", value: mode.rawValue)]
        let url = try makeURL(path: "/mode", queryItems: queryItems)
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.cachePolicy = .reloadIgnoringLocalCacheData
        _ = try await session.data(for: request)
    }
}

final class DemoRobotClient: RobotClient {
    var linkDropped: Bool = false
    private var mode: ControlMode = .app
    private var direction: Direction = .stop
    private var speed: Double = 0
    private var steering: Double = 0
    private var battery: Double = 87.0
    private var estop: Bool = false
    private let bootedAt: Date = Date()
    private var lastDriveAt: Date = Date()

    private func simulateDelay() async throws {
        let delayMs = UInt64.random(in: 15...45)
        try await Task.sleep(nanoseconds: delayMs * 1_000_000)
        if linkDropped {
            throw URLError(.networkConnectionLost)
        }
    }

    func getStatus() async throws -> RobotStatus {
        try await simulateDelay()
        let now = Date()
        let elapsedSec = now.timeIntervalSince(lastDriveAt)
        if mode == .app && direction != .stop && elapsedSec > 0.6 {
            direction = .stop
            speed = 0
        }

        let drain = direction == .stop ? 0.01 : 0.06
        battery = max(5.0, battery - drain)
        let voltage = 6.4 + (battery / 100.0) * 2.0

        return RobotStatus(
            mode: mode,
            direction: direction,
            speed: speed,
            steering: steering,
            batteryPercent: round(battery),
            batteryVoltage: (voltage * 100).rounded() / 100,
            estop: estop,
            gesture: mode == .gesture ? "Open palm — Forward" : nil,
            uptimeMs: Date().timeIntervalSince(bootedAt) * 1000,
            rssi: -50.0 + Double.random(in: -5...5)
        )
    }

    func drive(_ command: DriveCommand) async throws {
        try await simulateDelay()
        guard !estop && mode == .app else { return }
        direction = command.direction
        speed = command.direction == .stop ? 0 : Double(command.speed)
        steering = Double(command.steering)
        lastDriveAt = Date()
    }

    func emergencyStop() async throws {
        estop = true
        direction = .stop
        speed = 0
        steering = 0
        try await simulateDelay()
    }

    func resetEmergencyStop() async throws {
        try await simulateDelay()
        estop = false
    }

    func setMode(_ mode: ControlMode) async throws {
        try await simulateDelay()
        self.mode = mode
        direction = .stop
        speed = 0
        steering = 0
    }
}
