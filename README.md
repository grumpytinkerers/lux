# Lux

Read-only homelab data collector and authenticated settings UI. Serves a normalized JSON API for the Lux Apple TV app and a live NetOps dashboard preview in the web UI.

## Runtime

- Image: `ghcr.io/grumpytinkerers/lux:latest`
- Port: `8080`
- Volume: `/data` (SQLite, session secret, source settings)
- Health: `GET /healthz`

Optional environment:

- `PORT` (default `8080`)
- `DATA_DIR` (default `/data`)
- `COOKIE_SECURE` (`true` to set the Secure cookie flag; default off for LAN HTTP)
- `SESSION_SECRET` (generated and stored under `/data` when unset)
- `CACHE_TTL_SECONDS` (overrides the settings default of 30)

On first boot, if no user exists, Lux seeds the documented default account. Change the password from Account after signing in.

## API

Read-only dashboard endpoints (LAN-open unless a read-only API token is set):

- `GET /api/v1/dashboard`
- `GET /api/v1/network`
- `GET /api/v1/media`
- `GET /api/v1/containers`
- `GET /api/v1/hosts`

When a token is configured, send `Authorization: Bearer <token>` or `X-API-Key: <token>`. A signed-in settings session is also accepted.

The signed-in web preview uses `GET /api/preview`, which always requires the admin session cookie and returns the same live dashboard JSON as `GET /api/v1/dashboard`.

## Layout

- `server/` collector, API, and web UI
- `Dockerfile` multi-stage image
- `tvos/` native Apple TV app (XcodeGen + SwiftUI)

## Apple TV

On Mjolnir, generate and build the tvOS app with:

```bash
cd tvos
xcodegen generate
xcodebuild -project Lux.xcodeproj -scheme Lux -destination "generic/platform=tvOS Simulator" -configuration Debug build
```
