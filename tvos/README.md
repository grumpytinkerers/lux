# Lux Apple TV

Native SwiftUI wallboard for tvOS 17 and later. Reads `GET /api/v1/dashboard` from the Lux collector.

## Generate and build

On a Mac with Xcode 15 or later:

```bash
cd tvos
xcodegen generate
xcodebuild -project Lux.xcodeproj -scheme Lux -destination "generic/platform=tvOS Simulator" -configuration Debug build
```

Bundle ID: `uk.valhal.lux`

Default server URL: `https://lux.valhal.uk`

Turn on Demo Data in Settings to preview the wallboard before source API keys are configured.
