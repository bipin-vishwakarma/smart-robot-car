// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "SmartRobotCar",
    platforms: [
        .iOS(.v15)
    ],
    products: [
        .executable(
            name: "SmartRobotCar",
            targets: ["SmartRobotCar"]
        )
    ],
    targets: [
        .executableTarget(
            name: "SmartRobotCar",
            path: "SmartRobotCar"
        )
    ]
)
