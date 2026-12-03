// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "CiclolimaVoz",
    platforms: [.iOS(.v16)],
    products: [
        .library(
            name: "CiclolimaVoz",
            targets: ["VozPlugin"])
    ],
    dependencies: [
        .package(name: "capacitor-ios", path: "../../node_modules/@capacitor/ios")
    ],
    targets: [
        .target(
            name: "VozPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-ios")
            ],
            path: "ios/Sources/VozPlugin")
    ]
)
