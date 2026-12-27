import Foundation

enum DemoData {
    static func dashboard() -> DashboardPayload {
        let spark: [HistoryPoint] = (0..<18).map { i in
            HistoryPoint(time: "2026-12-27T\(String(format: "%02d", 6 + i / 2)):\(i % 2 == 0 ? "00" : "30"):00Z", value: 820 + Double((i * 17) % 140))
        }
        let history: [SpeedSample] = spark.enumerated().map { index, point in
            SpeedSample(
                idValue: "demo-\(index)",
                time: point.time,
                downloadMbps: point.value,
                uploadMbps: 108 + Double(index % 9),
                pingMs: 7.4 + Double(index % 4) * 0.3,
                status: "completed",
                server: "Cloudflare"
            )
        }
        let rx: [HistoryPoint] = (0..<16).map { HistoryPoint(time: "rx-\($0)", value: 40 + Double(($0 * 11) % 55)) }
        let tx: [HistoryPoint] = (0..<16).map { HistoryPoint(time: "tx-\($0)", value: 8 + Double(($0 * 5) % 18)) }

        let hosts = [
            HostInfo(host: "odin", online: true, cpuPercent: 22, memPercent: 48, uptimeSeconds: 1_845_200, load1: 1.4),
            HostInfo(host: "heimdall", online: true, cpuPercent: 11, memPercent: 36, uptimeSeconds: 2_402_110, load1: 0.6),
            HostInfo(host: "loki", online: true, cpuPercent: 34, memPercent: 61, uptimeSeconds: 954_440, load1: 2.1),
            HostInfo(host: "thor", online: true, cpuPercent: 18, memPercent: 42, uptimeSeconds: 1_220_090, load1: 0.9),
            HostInfo(host: "valhal", online: true, cpuPercent: 27, memPercent: 55, uptimeSeconds: 3_602_400, load1: 1.8),
        ]

        let streamsActive = [
            StreamItem(id: "s1", user: "David", title: "Dune: Part Two", client: "Apple TV", playback: "playing", bitrateMbps: 24.5, progressPercent: 42, lat: 51.5074, lon: -0.1278, city: "London", country: "GB"),
            StreamItem(id: "s2", user: "Freya", title: "The Bear - S3E4", client: "iPhone", playback: "playing", bitrateMbps: 8.2, progressPercent: 67, lat: 53.4808, lon: -2.2426, city: "Manchester", country: "GB"),
            StreamItem(id: "s3", user: "Kids", title: "Bluey", client: "iPad", playback: "paused", bitrateMbps: 4.1, progressPercent: 18, lat: 51.4545, lon: -2.5879, city: "Bristol", country: "GB"),
        ]
        let streamsRecent = [
            StreamItem(id: "r1", user: "Odin", title: "Arrival", client: "Shield", playback: "stopped", bitrateMbps: 18.0, progressPercent: 100, lat: 55.9533, lon: -3.1883, city: "Edinburgh", country: "GB", recent: true),
            StreamItem(id: "r2", user: "Sif", title: "Andor - S2E3", client: "Chrome", playback: "stopped", bitrateMbps: 12.4, progressPercent: 91, lat: 52.4862, lon: -1.8904, city: "Birmingham", country: "GB", recent: true),
        ]

        let containers: [ContainerItem] = [
            ("plex", 12.4, 18.0, 864000),
            ("sonarr", 2.1, 6.4, 864000),
            ("radarr", 1.8, 5.9, 864000),
            ("sabnzbd", 22.0, 9.1, 432000),
            ("tdarr", 41.5, 14.2, 432000),
            ("seerr", 0.8, 3.2, 864000),
            ("adguard", 1.1, 2.4, 1209600),
            ("gluetun", 0.6, 1.8, 604800),
            ("tracearr", 3.4, 7.7, 259200),
            ("tautulli", 1.5, 4.0, 864000),
            ("immich", 9.8, 22.5, 432000),
            ("maintainerr", 0.4, 2.1, 864000),
            ("grafana", 1.2, 5.5, 1209600),
            ("influxdb", 6.6, 16.8, 1209600),
            ("xyops", 2.7, 8.3, 604800),
            ("sleipnir", 0.3, 1.4, 259200),
            ("glance", 0.5, 2.0, 864000),
            ("homeassistant", 4.4, 11.0, 1209600),
            ("nginx", 0.7, 1.6, 1209600),
            ("watchtower", 0.2, 0.9, 864000),
        ].enumerated().map { index, row in
            ContainerItem(
                idValue: "c\(index)",
                name: row.0,
                names: [row.0],
                image: "\(row.0):latest",
                state: index == 18 ? "exited" : "running",
                status: index == 18 ? "Exited (0) 3 hours ago" : "Up \(index + 2) days",
                healthy: index != 18,
                cpuPercent: row.1,
                memBytes: row.2 * 1_000_000_00,
                memPercent: row.2,
                uptimeSeconds: row.3
            )
        }

        return DashboardPayload(
            generatedAt: ISO8601DateFormatter().string(from: Date()),
            cacheTtlSeconds: 30,
            sources: [:],
            hosts: hosts,
            wan: WanInfo(ip: "203.0.113.44", publicIp: "203.0.113.44", rxBytes: 9_812_334_221, txBytes: 2_441_002_110, rxHistory: rx, txHistory: tx),
            vpn: VpnInfo(ip: "198.51.100.27", state: "running", healthy: true),
            speedtest: SpeedtestInfo(downloadMbps: 934.2, uploadMbps: 112.6, pingMs: 7.8, jitterMs: 1.1, status: "completed", testedAt: "2026-12-27T11:00:00", server: "Cloudflare", history: history, sparkline: spark),
            adguard: AdGuardInfo(
                queries: 184220,
                blocked: 41208,
                allowed: 143012,
                blockPercent: 22.4,
                avgProcessingMs: 12.4,
                topBlocked: [
                    NamedCount(name: "adservice.google.com", count: 4201),
                    NamedCount(name: "telemetry.examplecdn.net", count: 3188),
                    NamedCount(name: "ads.yahoo.com", count: 2740),
                    NamedCount(name: "pixel.facebook.com", count: 1994),
                    NamedCount(name: "tracker.metriclabs.io", count: 1512),
                ],
                topQueried: [
                    NamedCount(name: "plex.tv", count: 8801),
                    NamedCount(name: "icloud.com", count: 6402),
                ],
                topBlockedDomain: "adservice.google.com"
            ),
            streams: StreamsInfo(activeCount: 3, totalMbps: 36.8, active: streamsActive, recent: streamsRecent),
            media: MediaPipeline(
                sabnzbd: SabnzbdInfo(status: "Downloading", speed: "48.2 MB/s", queueCount: 6, remaining: "18.4 GB", paused: false),
                tdarr: TdarrInfo(status: "ok", queue: 14, transcoding: 2),
                seerr: SeerrInfo(pending: 3, approved: 5, processing: 1, available: 42, total: 51),
                sonarr: ArrInfo(queueCount: 2, items: [QueueItem(title: "Andor S2E8", status: "downloading"), QueueItem(title: "Severance S2E5", status: "queued")]),
                radarr: ArrInfo(queueCount: 1, items: [QueueItem(title: "Heat 2", status: "downloading")])
            ),
            storage: StorageInfo(
                device: "md0",
                usedBytes: 28_400_000_000_000,
                totalBytes: 48_000_000_000_000,
                usedTb: 28.4,
                totalTb: 48.0,
                usedPercent: 59.2,
                raidState: "clean",
                raidLevel: "raid5",
                activeDisks: 5,
                failedDisks: 0,
                smartErrorCount: 0,
                temps: [
                    DiskTemp(device: "sda", host: "valhal", celsius: 34),
                    DiskTemp(device: "sdb", host: "valhal", celsius: 36),
                    DiskTemp(device: "sdc", host: "valhal", celsius: 35),
                    DiskTemp(device: "sdd", host: "valhal", celsius: 37),
                    DiskTemp(device: "sde", host: "valhal", celsius: 33),
                ],
                alerts: [],
                disks: [StorageDisk(host: "valhal", path: "/mnt/md0", device: "md0", usedPercent: 59.2, used: 28_400_000_000_000, total: 48_000_000_000_000)],
                smart: [
                    SmartDisk(host: "valhal", device: "sda", tempC: 34, errors: 0, health: "ok"),
                    SmartDisk(host: "valhal", device: "sdb", tempC: 36, errors: 0, health: "ok"),
                    SmartDisk(host: "valhal", device: "sdc", tempC: 35, errors: 0, health: "ok"),
                    SmartDisk(host: "valhal", device: "sdd", tempC: 37, errors: 0, health: "ok"),
                    SmartDisk(host: "valhal", device: "sde", tempC: 33, errors: 0, health: "ok"),
                ]
            ),
            containers: ContainersInfo(total: containers.count, running: containers.filter { $0.state == "running" }.count, healthy: containers.filter(\.healthy).count, items: containers),
            lanClients: [
                LanClient(hostname: "appletv-lounge", ip: "10.0.0.21", mac: "aa:bb:cc:00:00:21", rxBytes: 820_000_000, txBytes: 40_000_000),
                LanClient(hostname: "odin-desk", ip: "10.0.0.12", mac: "aa:bb:cc:00:00:12", rxBytes: 410_000_000, txBytes: 95_000_000),
                LanClient(hostname: "iphone-david", ip: "10.0.0.44", mac: "aa:bb:cc:00:00:44", rxBytes: 188_000_000, txBytes: 22_000_000),
                LanClient(hostname: "living-room-tv", ip: "10.0.0.30", mac: "aa:bb:cc:00:00:30", rxBytes: 142_000_000, txBytes: 8_000_000),
                LanClient(hostname: "nas-backup", ip: "10.0.0.8", mac: "aa:bb:cc:00:00:08", rxBytes: 96_000_000, txBytes: 210_000_000),
                LanClient(hostname: "ipad-kids", ip: "10.0.0.51", mac: "aa:bb:cc:00:00:51", rxBytes: 54_000_000, txBytes: 6_000_000),
                LanClient(hostname: "printer", ip: "10.0.0.9", mac: "aa:bb:cc:00:00:09", rxBytes: 2_400_000, txBytes: 800_000),
            ],
            xyops: XyOpsInfo(
                alerts: [
                    XyAlert(id: "a1", title: "Disk temp high", message: "sdd is 37 C", severity: "warning", host: "valhal", active: false),
                ],
                activeCount: 0,
                servers: [
                    XyServer(id: "odin", hostname: "odin", ip: "10.0.0.11"),
                    XyServer(id: "valhal", hostname: "valhal", ip: "10.0.0.5"),
                ]
            ),
            alerts: AlertSummary(level: "ok", count: 0, message: "All clear"),
            uptime: UptimeInfo(host: "valhal", seconds: 3_602_400),
            glance: "ok",
            sleipnir: "ok"
        )
    }
}
