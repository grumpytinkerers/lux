import Foundation

enum DemoData {
    static func dashboard() -> DashboardPayload {
        let spark: [HistoryPoint] = (0..<24).map { i in
            HistoryPoint(time: String(format: "2026-12-27T%02d:00:00Z", i), value: 820 + Double((i * 17) % 140))
        }
        let history: [SpeedSample] = spark.enumerated().map { index, point in
            SpeedSample(
                idValue: "demo-\(index)",
                time: point.time,
                downloadMbps: point.value,
                uploadMbps: 108 + Double(index % 9),
                pingMs: 7.4 + Double(index % 4) * 0.3,
                jitterMs: 0.8 + Double(index % 3) * 0.2,
                lossPct: Double(index % 5) * 0.1,
                status: "completed",
                server: "Cloudflare"
            )
        }
        let rx: [HistoryPoint] = (0..<16).map { HistoryPoint(time: "rx-\($0)", value: 40 + Double(($0 * 11) % 55)) }
        let tx: [HistoryPoint] = (0..<16).map { HistoryPoint(time: "tx-\($0)", value: 8 + Double(($0 * 5) % 18)) }

        func cores(_ count: Int, base: Double) -> [HostCore] {
            (0..<count).map { i in
                let total = min(96, max(4, base + Double((i * 11) % 28) - 8))
                return HostCore(
                    id: "cpu\(i)",
                    sysPct: total * 0.28,
                    userPct: total * 0.62,
                    iowaitPct: total * 0.10,
                    totalPct: total
                )
            }
        }

        func host(
            name: String,
            cpu: Double,
            mem: Double,
            uptime: Double,
            load: Double,
            temp: Double,
            coreCount: Int,
            rxBps: Double,
            txBps: Double,
            readBps: Double,
            writeBps: Double
        ) -> HostInfo {
            let coreRows = cores(coreCount, base: cpu)
            return HostInfo(
                host: name,
                online: true,
                cpu: HostCpu(
                    usagePercent: cpu,
                    sysPct: cpu * 0.3,
                    userPct: cpu * 0.58,
                    iowaitPct: cpu * 0.08,
                    stealPct: 0.4,
                    idlePct: 100 - cpu,
                    cores: coreRows,
                    coreCount: Double(coreCount),
                    uptimeSeconds: uptime,
                    load1: load,
                    load5: load * 0.82,
                    load15: load * 0.7,
                    tempC: temp
                ),
                mem: HostMem(
                    usedPercent: mem,
                    used: mem * 340_000_000,
                    total: 34_359_738_368,
                    available: (100 - mem) * 340_000_000,
                    freeBytes: 8_200_000_000,
                    usedBytes: mem / 100 * 34_359_738_368,
                    cachedBytes: 6_400_000_000,
                    totalBytes: 34_359_738_368,
                    usedPct: mem,
                    swapUsedBytes: 1_200_000_000,
                    swapTotalBytes: 8_589_934_592,
                    swapPercent: 14
                ),
                system: HostSystem(load1: load, load5: load * 0.82, load15: load * 0.7, uptime: uptime, nCpus: Double(coreCount), time: nil),
                network: HostNetwork(
                    interfaceName: "eth0",
                    rxBps: rxBps,
                    txBps: txBps,
                    rxTotalBytes: 9_812_334_221,
                    txTotalBytes: 2_441_002_110,
                    retransPct: 0.18,
                    tcpActive: 42,
                    tcpPassive: 18,
                    tcpFails: 1,
                    rxHistory: (0..<16).map { i in
                        HistoryPoint(time: "rx-\(name)-\(i)", value: max(80_000, rxBps * (0.72 + Double((i * 5) % 9) / 20)))
                    },
                    txHistory: (0..<16).map { i in
                        HistoryPoint(time: "tx-\(name)-\(i)", value: max(20_000, txBps * (0.68 + Double((i * 3) % 7) / 18)))
                    }
                ),
                diskIo: HostDiskIo(readBps: readBps, writeBps: writeBps, readTotalBytes: 812_000_000_000, writeTotalBytes: 244_000_000_000),
                cpuPercent: cpu,
                memPercent: mem,
                uptimeSeconds: uptime,
                load1: load,
                load5: load * 0.82,
                load15: load * 0.7,
                tempC: temp,
                coreCount: Double(coreCount),
                cpuHistory: (0..<16).map { i in
                    HistoryPoint(time: "cpu-\(name)-\(i)", value: min(96, max(4, cpu + Double((i * 7) % 11) - 5)))
                },
                memHistory: (0..<16).map { i in
                    HistoryPoint(time: "mem-\(name)-\(i)", value: min(96, max(8, mem + Double((i * 5) % 9) - 4)))
                },
                diskPercent: name == "valhal" ? 42 : 38 + Double(name.count),
                diskUsedBytes: name == "valhal" ? 420_000_000_000 : 180_000_000_000,
                diskTotalBytes: name == "valhal" ? 1_000_000_000_000 : 512_000_000_000,
                diskPath: name == "valhal" ? "/" : "/"
            )
        }

        let hosts = [
            host(name: "odin", cpu: 22, mem: 48, uptime: 1_845_200, load: 1.4, temp: 47, coreCount: 8, rxBps: 18_400_000, txBps: 6_200_000, readBps: 42_000_000, writeBps: 11_000_000),
            host(name: "heimdall", cpu: 11, mem: 36, uptime: 2_402_110, load: 0.6, temp: 41, coreCount: 4, rxBps: 4_200_000, txBps: 1_800_000, readBps: 8_000_000, writeBps: 2_400_000),
            host(name: "loki", cpu: 34, mem: 61, uptime: 954_440, load: 2.1, temp: 52, coreCount: 16, rxBps: 22_000_000, txBps: 9_400_000, readBps: 64_000_000, writeBps: 18_000_000),
            host(name: "valhal", cpu: 27, mem: 55, uptime: 3_602_400, load: 1.8, temp: 39, coreCount: 8, rxBps: 86_000_000, txBps: 14_000_000, readBps: 120_000_000, writeBps: 36_000_000),
        ]

        let streamsActive = [
            StreamItem(id: "s1", user: "David", title: "Dune: Part Two", client: "Apple TV", playback: "direct play", bitrateMbps: 24.5, progressPercent: 42, lat: 51.5074, lon: -0.1278, lng: -0.1278, status: "playing", city: "London", country: "GB"),
            StreamItem(id: "s2", user: "Freya", title: "The Bear - S3E4", client: "iPhone", playback: "transcode", bitrateMbps: 8.2, progressPercent: 67, lat: 53.4808, lon: -2.2426, lng: -2.2426, status: "playing", city: "Manchester", country: "GB"),
            StreamItem(id: "s3", user: "Kids", title: "Bluey", client: "iPad", playback: "paused", bitrateMbps: 4.1, progressPercent: 18, lat: 51.4545, lon: -2.5879, lng: -2.5879, status: "paused", city: "Bristol", country: "GB"),
        ]
        let streamsRecent = [
            StreamItem(id: "r1", user: "Odin", title: "Arrival", client: "Shield", playback: "stopped", bitrateMbps: 18.0, progressPercent: 100, lat: 55.9533, lon: -3.1883, lng: -3.1883, status: "stopped", city: "Edinburgh", country: "GB", recent: true),
            StreamItem(id: "r2", user: "Sif", title: "Andor - S2E3", client: "Chrome", playback: "stopped", bitrateMbps: 12.4, progressPercent: 91, lat: 52.4862, lon: -1.8904, lng: -1.8904, status: "stopped", city: "Birmingham", country: "GB", recent: true),
        ]

        let containers: [ContainerItem] = [
            ("plex", 12.4, 18.0, 864000),
            ("sonarr", 2.1, 6.4, 864000),
            ("radarr", 1.8, 5.9, 864000),
            ("sabnzbd", 22.0, 9.1, 432000),
            ("tdarr", 41.5, 14.2, 432000),
            ("seerr", 0.8, 3.2, 864000),
            ("adguard", 1.1, 2.4, 1_209_600),
            ("gluetun", 0.6, 1.8, 604800),
            ("tracearr", 3.4, 7.7, 259200),
            ("immich", 9.8, 22.5, 432000),
            ("maintainerr", 0.4, 2.1, 864000),
            ("grafana", 1.2, 5.5, 1_209_600),
            ("influxdb", 6.6, 16.8, 1_209_600),
            ("xyops", 2.7, 8.3, 604800),
            ("sleipnir", 0.3, 1.4, 259200),
            ("glance", 0.5, 2.0, 864000),
            ("homeassistant", 4.4, 11.0, 1_209_600),
            ("nginx", 0.7, 1.6, 1_209_600),
            ("watchtower", 0.2, 0.9, 864000),
        ].enumerated().map { index, row in
            ContainerItem(
                idValue: "c\(index)",
                name: row.0,
                names: [row.0],
                image: "\(row.0):latest",
                state: index == 17 ? "exited" : "running",
                status: index == 17 ? "Exited (0) 3 hours ago" : "Up \(index + 2) days",
                healthy: index != 17,
                health: index != 17 ? "healthy" : "exited",
                host: "odin",
                cpuPercent: row.1,
                cpuPct: row.1,
                memBytes: row.2 * 80_000_000,
                memUsedBytes: row.2 * 80_000_000,
                memLimitBytes: 8_589_934_592,
                memPercent: row.2,
                memPct: row.2,
                netRxBytes: 120_000_000 + Double(index) * 8_000_000,
                netTxBytes: 40_000_000 + Double(index) * 3_000_000,
                blockReadBytes: 90_000_000 + Double(index) * 4_000_000,
                blockWriteBytes: 22_000_000 + Double(index) * 1_500_000,
                netRxBps: 180_000 + Double(index) * 42_000,
                netTxBps: 60_000 + Double(index) * 18_000,
                blockReadBps: 90_000 + Double(index) * 12_000,
                blockWriteBps: 30_000 + Double(index) * 6_000,
                uptimeSeconds: row.3,
                uptime: row.3
            )
        }

        let hourlyQueries = (0..<24).map { Double(4200 + (($0 * 173) % 1800)) }
        let hourlyBlocked = hourlyQueries.enumerated().map { index, value in value * (0.18 + Double(index % 4) * 0.02) }

        return DashboardPayload(
            generatedAt: ISO8601DateFormatter().string(from: Date()),
            cacheTtlSeconds: 30,
            sources: [
                "influxdb": SourceStatus(id: "influxdb", name: "InfluxDB", enabled: true, status: "ok"),
                "docker": SourceStatus(id: "docker", name: "Docker", enabled: true, status: "ok"),
                "adguard": SourceStatus(id: "adguard", name: "AdGuard", enabled: true, status: "ok"),
                "sleipnir": SourceStatus(id: "sleipnir", name: "Sleipnir", enabled: true, status: "ok"),
                "xyops": SourceStatus(id: "xyops", name: "xyOps", enabled: true, status: "ok"),
                "plex": SourceStatus(id: "plex", name: "Plex", enabled: true, status: "ok"),
                "tracearr": SourceStatus(id: "tracearr", name: "Tracearr", enabled: true, status: "ok"),
                "gluetun": SourceStatus(id: "gluetun", name: "Gluetun", enabled: true, status: "ok"),
                "seerr": SourceStatus(id: "seerr", name: "Seerr", enabled: true, status: "ok"),
                "sonarr": SourceStatus(id: "sonarr", name: "Sonarr", enabled: true, status: "ok"),
                "radarr": SourceStatus(id: "radarr", name: "Radarr", enabled: true, status: "ok"),
                "sabnzbd": SourceStatus(id: "sabnzbd", name: "SABnzbd", enabled: true, status: "ok"),
                "tdarr": SourceStatus(id: "tdarr", name: "Tdarr", enabled: true, status: "ok"),
                "immich": SourceStatus(id: "immich", name: "Immich", enabled: true, status: "ok"),
                "maintainerr": SourceStatus(id: "maintainerr", name: "Maintainerr", enabled: true, status: "ok"),
                "glance": SourceStatus(id: "glance", name: "Glance", enabled: true, status: "ok"),
                "homeassistant": SourceStatus(id: "homeassistant", name: "Home Assistant", enabled: true, status: "unreachable"),
            ],
            hosts: hosts,
            wan: WanInfo(ip: "203.0.113.44", publicIp: "203.0.113.44", rxBytes: 9_812_334_221, txBytes: 2_441_002_110, rxBps: 86_000_000, txBps: 14_000_000, rxHistory: rx, txHistory: tx),
            vpn: VpnInfo(ip: "198.51.100.27", state: "running", healthy: true),
            speedtest: SpeedtestInfo(downloadMbps: 934.2, uploadMbps: 112.6, pingMs: 7.8, jitterMs: 1.1, lossPct: 0.1, status: "completed", testedAt: "2026-12-27T11:00:00", server: "Cloudflare", history: history, sparkline: spark),
            adguard: AdGuardInfo(
                queries: 184220,
                blocked: 41208,
                allowed: 143012,
                blockPercent: 22.4,
                blockRatePct: 22.4,
                avgProcessingMs: 12.4,
                timeUnits: "hours",
                hourlyQueries: hourlyQueries,
                hourlyBlocked: hourlyBlocked,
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
                    NamedCount(name: "apple.com", count: 4108),
                ],
                topClients: [
                    NamedCount(name: "appletv-lounge", count: 18220),
                    NamedCount(name: "odin-desk", count: 9402),
                    NamedCount(name: "iphone-david", count: 6108),
                ],
                topUpstreams: [
                    NamedCount(name: "1.1.1.1", count: 120440),
                    NamedCount(name: "8.8.8.8", count: 40112),
                ],
                topBlockedDomain: "adservice.google.com"
            ),
            streams: StreamsInfo(
                activeCount: 3,
                totalMbps: 36.8,
                active: streamsActive,
                recent: streamsRecent,
                users: [
                    PlexUserStat(name: "David", plays: 182, duration: 420000),
                    PlexUserStat(name: "Freya", plays: 96, duration: 210000),
                    PlexUserStat(name: "Kids", plays: 74, duration: 98000),
                    PlexUserStat(name: "Sif", plays: 41, duration: 76000),
                ]
            ),
            media: MediaPipeline(
                sabnzbd: SabnzbdInfo(
                    status: "Downloading",
                    speed: "48.2 MB/s",
                    queueCount: 6,
                    remaining: "18.4 GB",
                    paused: false,
                    downloads: [
                        SabDownload(title: "Andor.S2E8", status: "Downloading", size: "4.2 GB", timeleft: "0:08:12", percentage: 62),
                        SabDownload(title: "Heat.2", status: "Queued", size: "18.1 GB", timeleft: "0:42:00", percentage: 0),
                    ],
                    daySize: "18.2 GB",
                    weekSize: "96.5 GB",
                    monthSize: "410.1 GB",
                    totalSize: "8.4 TB",
                    diskspace1: 842.4,
                    diskspaceGb: 842.4
                ),
                tdarr: TdarrInfo(status: "ok", queue: 14, transcoding: 2, workers: 2, fps: 42),
                seerr: SeerrInfo(
                    pending: 3,
                    approved: 5,
                    processing: 1,
                    available: 42,
                    total: 51,
                    movie: 22,
                    tv: 29,
                    requests: [
                        SeerrRequest(idValue: "1", title: "Heat 2", mediaType: "movie", requestedBy: "David", status: "pending", requestedAt: "2026-12-27T10:00:00Z"),
                        SeerrRequest(idValue: "2", title: "Severance S2E5", mediaType: "tv", requestedBy: "Freya", status: "pending", requestedAt: "2026-12-27T09:12:00Z"),
                        SeerrRequest(idValue: "3", title: "Andor S2E8", mediaType: "tv", requestedBy: "David", status: "approved", requestedAt: "2026-12-26T21:04:00Z"),
                    ],
                    pendingRequests: [
                        SeerrRequest(idValue: "1", title: "Heat 2", mediaType: "movie", requestedBy: "David", status: "pending", requestedAt: "2026-12-27T10:00:00Z"),
                        SeerrRequest(idValue: "2", title: "Severance S2E5", mediaType: "tv", requestedBy: "Freya", status: "pending", requestedAt: "2026-12-27T09:12:00Z"),
                    ]
                ),
                sonarr: ArrInfo(
                    queueCount: 2,
                    items: [QueueItem(title: "Andor S2E8", status: "downloading"), QueueItem(title: "Severance S2E5", status: "queued")],
                    seriesCount: 86,
                    episodeFileCount: 1840,
                    upcoming: [
                        UpcomingItem(title: "Andor", mediaType: "tv", date: "2026-12-29T02:00:00Z", subtitle: "S02E08  Who Is Alive?"),
                        UpcomingItem(title: "Severance", mediaType: "tv", date: "2026-12-31T01:00:00Z", subtitle: "S02E06  Attila"),
                    ]
                ),
                radarr: ArrInfo(
                    queueCount: 1,
                    items: [QueueItem(title: "Heat 2", status: "downloading")],
                    movieCount: 412,
                    sizeOnDiskBytes: 8_400_000_000_000,
                    upcoming: [UpcomingItem(title: "Heat 2", mediaType: "movie", date: "2026-12-30T00:00:00Z", subtitle: "Digital")]
                ),
                plex: PlexLibraryInfo(
                    movies: 412,
                    shows: 86,
                    episodes: 1840,
                    music: 54,
                    totalItems: 2392,
                    recentlyAdded: [
                        PlexRecentItem(title: "Arrival", type: "movie", addedAt: "2026-12-27T08:00:00Z"),
                        PlexRecentItem(title: "Severance - E5", type: "episode", addedAt: "2026-12-26T21:00:00Z"),
                    ]
                ),
                tracearr: TracearrMediaInfo(
                    dailyPlays: (0..<14).map { index in
                        PlayDay(date: String(format: "2026-12-%02d", index + 14), movies: 2 + (index % 4), tv: 4 + (index % 5), total: 6 + (index % 7))
                    },
                    streamMix: StreamMix(directPlay: 86, directStream: 18, transcode: 22, total: 126),
                    users: [
                        PlexUserStat(name: "David", plays: 182, duration: 420000),
                        PlexUserStat(name: "Freya", plays: 96, duration: 210000),
                    ],
                    recent: streamsRecent
                ),
                dailyPlays: (0..<14).map { index in
                    PlayDay(date: String(format: "2026-12-%02d", index + 14), movies: 2 + (index % 4), tv: 4 + (index % 5), total: 6 + (index % 7))
                },
                playbackMix: StreamMix(directPlay: 86, directStream: 18, transcode: 22, total: 126),
                upcoming: [
                    UpcomingItem(title: "Andor", mediaType: "tv", date: "2026-12-29T02:00:00Z", subtitle: "S02E08  Who Is Alive?"),
                    UpcomingItem(title: "Heat 2", mediaType: "movie", date: "2026-12-30T00:00:00Z", subtitle: "Digital"),
                    UpcomingItem(title: "Severance", mediaType: "tv", date: "2026-12-31T01:00:00Z", subtitle: "S02E06  Attila"),
                ]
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
                LanClient(hostname: "appletv-lounge", ip: "10.0.0.21", mac: "aa:bb:cc:00:00:21", group: "lan", band: "5ghz", rxBytes: 820_000_000, txBytes: 40_000_000, rxBps: 18_000_000, txBps: 1_200_000),
                LanClient(hostname: "odin-desk", ip: "10.0.0.12", mac: "aa:bb:cc:00:00:12", group: "lan", band: "wired", rxBytes: 410_000_000, txBytes: 95_000_000, rxBps: 6_400_000, txBps: 2_100_000),
                LanClient(hostname: "iphone-david", ip: "10.0.0.44", mac: "aa:bb:cc:00:00:44", group: "wifi", band: "5ghz", rxBytes: 188_000_000, txBytes: 22_000_000, rxBps: 2_200_000, txBps: 400_000),
                LanClient(hostname: "living-room-tv", ip: "10.0.0.30", mac: "aa:bb:cc:00:00:30", group: "lan", band: "wired", rxBytes: 142_000_000, txBytes: 8_000_000, rxBps: 9_800_000, txBps: 200_000),
                LanClient(hostname: "nas-backup", ip: "10.0.0.8", mac: "aa:bb:cc:00:00:08", group: "lan", band: "wired", rxBytes: 96_000_000, txBytes: 210_000_000, rxBps: 1_100_000, txBps: 8_400_000),
                LanClient(hostname: "ipad-kids", ip: "10.0.0.51", mac: "aa:bb:cc:00:00:51", group: "wifi", band: "2.4ghz", rxBytes: 54_000_000, txBytes: 6_000_000, rxBps: 800_000, txBps: 90_000),
                LanClient(hostname: "printer", ip: "10.0.0.9", mac: "aa:bb:cc:00:00:09", group: "lan", band: "wired", rxBytes: 2_400_000, txBytes: 800_000, rxBps: 12_000, txBps: 4_000),
            ],
            xyops: XyOpsInfo(
                alerts: [
                    XyAlert(id: "a1", title: "Disk temp high", message: "sdd is 37 C", severity: "warning", host: "valhal", active: false),
                    XyAlert(id: "a2", title: "Backup window", message: "Nightly snapshot running", severity: "info", host: "odin", active: false),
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
            sleipnir: "ok",
            logoText: "LUX"
        )
    }
}
