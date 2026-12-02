import Foundation
import Combine

@MainActor
final class RobotViewModel: ObservableObject {
    // Connection State
    @Published var host: String = UserDefaults.standard.string(forKey: "smart-robot-car:host") ?? Constants.defaultHost {
        didSet { UserDefaults.standard.set(host, forKey: "smart-robot-car:host") }
    }
    @Published var demoMode: Bool = true
    @Published var link: LinkStatus = .disconnected
    @Published var status: RobotStatus?
    @Published var latencyMs: Int?
    @Published var blockedReason: String?

    // Driving State
    @Published var mode: ControlMode = .app
    @Published var modeChanging: Bool = false
    @Published var estop: Bool = false
    @Published var speedLimit: Int = 50
    @Published var throttle: Direction = .stop
    @Published var steerInput: SteerInput = .center
    @Published var steeringAngle: Double = 0.0

    // Logs
    @Published var logs: [LogEntry] = []

    // Internal client and timers
    private var client: RobotClient?
    private var demoClient = DemoRobotClient()
    private var statusTimer: Timer?
    private var driveTimer: Timer?
    private var steeringTimer: Timer?
    private var failureCount = 0
    private var lastSentMoving = false
    private var driveInFlight = false

    var isControlsLocked: Bool {
        link != .connected || estop || mode != .app || modeChanging
    }

    var displayDirection: Direction {
        if mode == .gesture {
            return status?.direction ?? .stop
        }
        return throttle
    }

    var displaySteering: Double {
        if mode == .gesture {
            return status?.steering ?? 0.0
        }
        return steeringAngle
    }

    var displaySpeed: Int {
        if mode == .gesture {
            return Int(status?.speed ?? 0.0)
        }
        return speedLimit
    }

    init() {
        startSteeringLoop()
    }

    // MARK: - Logging
    func addLog(_ level: LogLevel, _ message: String) {
        let entry = LogEntry(level: level, message: message)
        logs.insert(entry, at: 0)
        if logs.count > 50 { logs.removeLast() }
    }

    func blockWithReason(_ reason: String) {
        HapticFeedback.shared.warning()
        blockedReason = reason
        addLog(.warn, reason)
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak self] in
            if self?.blockedReason == reason {
                self?.blockedReason = nil
            }
        }
    }

    // MARK: - Connection
    func connect() {
        guard link != .connecting else { return }
        link = .connecting
        addLog(.info, demoMode ? "Starting in-app Demo Mode…" : "Connecting to http://\(host)…")

        let activeClient: RobotClient
        if demoMode {
            demoClient.linkDropped = false
            activeClient = demoClient
        } else {
            activeClient = ESP32Client(host: host)
        }

        Task {
            do {
                let initialStatus = try await activeClient.getStatus()
                try await activeClient.setMode(self.mode)
                self.client = activeClient
                self.failureCount = 0
                self.link = .connected
                self.status = initialStatus
                if initialStatus.estop == true {
                    self.estop = true
                }
                HapticFeedback.shared.success()
                self.addLog(.success, self.demoMode ? "Connected to simulator (Demo Mode)." : "Connected to ESP32.")
                self.startStatusPolling()
                self.startDriveLoop()
            } catch {
                self.client = nil
                self.link = .disconnected
                HapticFeedback.shared.emergencyStop()
                self.addLog(.error, "Connection failed: \(error.localizedDescription)")
            }
        }
    }

    func disconnect() {
        stopAllMotion()
        client = nil
        link = .disconnected
        stopStatusPolling()
        stopDriveLoop()
        addLog(.info, "Disconnected from robot.")
    }

    func toggleDemoMode(_ enabled: Bool) {
        if link != .disconnected {
            disconnect()
        }
        demoMode = enabled
        addLog(.info, enabled ? "Switched to Demo Mode simulator." : "Switched to live ESP32 Wi-Fi.")
    }

    // MARK: - Drive Inputs
    func pressInput(_ input: DriveInput) {
        guard link == .connected else {
            blockWithReason(link == .lost ? "Signal lost — command rejected" : "Not connected to ESP32")
            return
        }
        guard !estop else {
            blockWithReason("Emergency stop engaged — reset before driving")
            return
        }
        guard mode == .app else {
            blockWithReason("Gesture mode active — app driving locked")
            return
        }

        HapticFeedback.shared.buttonPress()

        switch input {
        case .forward:
            if throttle == .reverse {
                blockWithReason("Conflicting command: release Reverse first")
                return
            }
            throttle = .forward
        case .reverse:
            if throttle == .forward {
                blockWithReason("Conflicting command: release Forward first")
                return
            }
            throttle = .reverse
        case .left:
            if steerInput == .right {
                blockWithReason("Conflicting command: release Right first")
                return
            }
            steerInput = .left
        case .right:
            if steerInput == .left {
                blockWithReason("Conflicting command: release Left first")
                return
            }
            steerInput = .right
        }
    }

    func releaseInput(_ input: DriveInput) {
        switch input {
        case .forward:
            if throttle == .forward { throttle = .stop }
        case .reverse:
            if throttle == .reverse { throttle = .stop }
        case .left:
            if steerInput == .left { steerInput = .center }
        case .right:
            if steerInput == .right { steerInput = .center }
        }

        // If stopped, instantly dispatch stop
        if throttle == .stop && steerInput == .center {
            stopAllMotion()
        }
    }

    func stopAllMotion() {
        throttle = .stop
        steerInput = .center
        steeringAngle = 0.0
        lastSentMoving = false
        Task { [weak self] in
            try? await self?.client?.drive(DriveCommand(direction: .stop, speed: 0, steering: 0))
        }
    }

    // MARK: - Emergency Stop
    func triggerEmergencyStop() {
        estop = true
        throttle = .stop
        steerInput = .center
        steeringAngle = 0.0
        lastSentMoving = false
        HapticFeedback.shared.emergencyStop()
        addLog(.error, "EMERGENCY STOP ENGAGED! Motors halted.")

        // Send multiple stop commands for packet loss resilience
        Task { [weak self] in
            guard let client = self?.client else { return }
            for _ in 0..<3 {
                try? await client.emergencyStop()
            }
        }
    }

    func resetEmergencyStop() {
        Task {
            do {
                try await client?.resetEmergencyStop()
                self.estop = false
                HapticFeedback.shared.success()
                self.addLog(.success, "Emergency stop released. Ready to drive.")
            } catch {
                self.addLog(.error, "Failed to release E-stop on ESP32.")
            }
        }
    }

    // MARK: - Mode Change
    func changeMode(_ nextMode: ControlMode) {
        guard nextMode != mode && !modeChanging else { return }
        stopAllMotion()
        modeChanging = true

        Task {
            do {
                try await client?.setMode(nextMode)
                self.mode = nextMode
                self.modeChanging = false
                HapticFeedback.shared.softTouch()
                self.addLog(.info, nextMode == .gesture ? "Gesture mode active. Laptop has authority." : "Phone app mode active. Touch controls unlocked.")
            } catch {
                self.modeChanging = false
                self.addLog(.error, "Mode change failed — ESP32 did not acknowledge.")
            }
        }
    }

    // MARK: - Loops
    private func startStatusPolling() {
        stopStatusPolling()
        statusTimer = Timer.scheduledTimer(withTimeInterval: Constants.statusInterval, repeats: true) { [weak self] _ in
            guard let self = self, self.link == .connected || self.link == .lost else { return }
            Task {
                let start = CFAbsoluteTimeGetCurrent()
                do {
                    guard let client = self.client else { return }
                    let newStatus = try await client.getStatus()
                    let elapsed = Int((CFAbsoluteTimeGetCurrent() - start) * 1000)
                    self.status = newStatus
                    self.latencyMs = elapsed
                    self.failureCount = 0

                    if self.link == .lost {
                        self.link = .connected
                        self.addLog(.success, "Signal restored. Car remains parked until command.")
                    }
                    if newStatus.estop == true && !self.estop {
                        self.estop = true
                        self.stopAllMotion()
                    }
                } catch {
                    self.failureCount += 1
                    if self.link == .connected && self.failureCount >= Constants.failuresBeforeLoss {
                        self.link = .lost
                        self.stopAllMotion()
                        self.addLog(.error, "Connection lost! Motion halted.")
                    }
                }
            }
        }
    }

    private func stopStatusPolling() {
        statusTimer?.invalidate()
        statusTimer = nil
    }

    private func startDriveLoop() {
        stopDriveLoop()
        driveTimer = Timer.scheduledTimer(withTimeInterval: Constants.driveInterval, repeats: true) { [weak self] _ in
            guard let self = self, self.link == .connected, self.mode == .app, !self.estop, !self.driveInFlight else { return }

            let moving = self.throttle != .stop || self.steeringAngle != 0
            if !moving && !self.lastSentMoving { return }

            self.driveInFlight = true
            self.lastSentMoving = moving
            let cmd = DriveCommand(
                direction: self.throttle,
                speed: self.throttle == .stop ? 0 : self.speedLimit,
                steering: Int(self.steeringAngle.rounded())
            )

            Task {
                try? await self.client?.drive(cmd)
                self.driveInFlight = false
            }
        }
    }

    private func stopDriveLoop() {
        driveTimer?.invalidate()
        driveTimer = nil
    }

    private func startSteeringLoop() {
        steeringTimer?.invalidate()
        steeringTimer = Timer.scheduledTimer(withTimeInterval: 0.03, repeats: true) { [weak self] _ in
            guard let self = self else { return }
            let target: Double
            switch self.steerInput {
            case .left: target = -Constants.maxSteerAngle
            case .right: target = Constants.maxSteerAngle
            case .center: target = 0.0
            }

            let step = 3.0
            if abs(target - self.steeringAngle) <= step {
                self.steeringAngle = target
            } else {
                self.steeringAngle += (target > self.steeringAngle ? 1 : -1) * step
            }
        }
    }
}
