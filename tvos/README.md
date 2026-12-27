# Lux Apple TV

Native SwiftUI Apple TV app for tvOS 17 and later. Reads `GET /api/v1/dashboard` from the Lux collector and presents Status, Network, Media, Containers, and Settings.

## Generate and build

On a Mac with Xcode 15 or later:

```bash
cd tvos
xcodegen generate
xcodebuild -project Lux.xcodeproj -scheme Lux -destination "generic/platform=tvOS Simulator" -configuration Debug build
```

Bundle ID: `uk.valhal.lux`

Default server URL: `https://lux.valhal.uk`

Turn on Demo Data in Settings to preview Status, Network, Media, and Containers before source API keys are configured.
